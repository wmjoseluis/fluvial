<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        $stmt = $db->query("SELECT clave, valor FROM configuracion");
        $result = [];
        foreach ($stmt->fetchAll() as $row) {
            $result[$row['clave']] = $row['valor'];
        }
        jsonResponse($result);
        break;

    case 'POST':
        if (!empty($_FILES)) {
            $clave = $_POST['clave'] ?? '';
            if (!in_array($clave, ['logo_izquierdo', 'logo_derecho'])) {
                jsonResponse(['error' => 'Clave inválida'], 400);
            }
            $archivo = $_FILES['archivo'] ?? null;
            if (!$archivo || $archivo['error'] !== UPLOAD_ERR_OK) {
                jsonResponse(['error' => 'Archivo requerido'], 400);
            }
            $ext = strtolower(pathinfo($archivo['name'], PATHINFO_EXTENSION));
            if (!in_array($ext, ['png', 'jpg', 'jpeg', 'gif', 'webp'])) {
                jsonResponse(['error' => 'Formato no permitido (png, jpg, gif, webp)'], 400);
            }
            $uploadDir = __DIR__ . '/../../frontend/img/';
            if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);
            $filename = $clave . '.' . $ext;
            $destino = $uploadDir . $filename;
            if (move_uploaded_file($archivo['tmp_name'], $destino)) {
                $ruta = 'img/' . $filename;
                $stmt = $db->prepare("INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = ?");
                $stmt->execute([$clave, $ruta, $ruta]);
                jsonResponse(['mensaje' => 'Logo subido', 'ruta' => $ruta]);
            } else {
                jsonResponse(['error' => 'Error al subir archivo'], 500);
            }
        } else {
            $data = getInput();
            $clave = $data['clave'] ?? null;
            $valor = $data['valor'] ?? null;
            if (!$clave) jsonResponse(['error' => 'Clave requerida'], 400);
            $stmt = $db->prepare("INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = ?");
            $stmt->execute([$clave, $valor, $valor]);
            jsonResponse(['mensaje' => 'Guardado']);
        }
        break;

    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

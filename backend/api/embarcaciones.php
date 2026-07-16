<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        $stmt = $db->query("SELECT e.id, e.nombre, e.capacidad_peso, e.capacidad_asientos, e.placa, e.motorista_id, e.tarjeta_propiedad,
            p.nombres AS motorista_nombre, p.dni AS motorista_dni, p.licencia AS motorista_licencia, p.clase AS motorista_clase
            FROM embarcaciones e
            LEFT JOIN personas p ON e.motorista_id = p.id
            WHERE e.activo = 1 ORDER BY e.nombre ASC");
        jsonResponse($stmt->fetchAll());
        break;

    case 'POST':
        $data = getInput();
        $nombre = trim($data['nombre'] ?? '');
        if (!$nombre) jsonResponse(['error' => 'Nombre requerido'], 400);
        $stmt = $db->prepare("INSERT INTO embarcaciones (nombre, capacidad_peso, capacidad_asientos, placa, motorista_id, tarjeta_propiedad) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $nombre,
            $data['capacidad_peso'] ?? null,
            $data['capacidad_asientos'] ?? null,
            $data['placa'] ?? null,
            $data['motorista_id'] ?? null,
            $data['tarjeta_propiedad'] ?? null
        ]);
        $id = $db->lastInsertId();
        $stmt = $db->prepare("SELECT e.*, p.nombres AS motorista_nombre, p.dni AS motorista_dni, p.licencia AS motorista_licencia, p.clase AS motorista_clase
            FROM embarcaciones e LEFT JOIN personas p ON e.motorista_id = p.id WHERE e.id = ?");
        $stmt->execute([$id]);
        jsonResponse($stmt->fetch(), 201);
        break;

    case 'PUT':
        $data = getInput();
        $id = $_GET['id'] ?? $data['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $fields = [];
        $values = [];
        foreach (['nombre', 'capacidad_peso', 'capacidad_asientos', 'placa', 'motorista_id', 'tarjeta_propiedad'] as $f) {
            if (isset($data[$f])) {
                $fields[] = "$f=?";
                $values[] = $data[$f];
            }
        }
        if (empty($fields)) jsonResponse(['error' => 'Sin datos para actualizar'], 400);
        $values[] = $id;
        $stmt = $db->prepare("UPDATE embarcaciones SET " . implode(',', $fields) . " WHERE id=?");
        $stmt->execute($values);
        jsonResponse(['mensaje' => 'Actualizado correctamente']);
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $stmt = $db->prepare("UPDATE embarcaciones SET activo = 0 WHERE id = ?");
        $stmt->execute([$id]);
        if ($stmt->rowCount() === 0) jsonResponse(['error' => 'No encontrado'], 404);
        jsonResponse(['mensaje' => 'Eliminado correctamente']);
        break;

    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

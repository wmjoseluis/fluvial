<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        $stmt = $db->query("SELECT id, nombre FROM comunidades WHERE activo = 1 ORDER BY nombre ASC");
        jsonResponse($stmt->fetchAll());
        break;

    case 'POST':
        $data = getInput();
        $nombre = trim($data['nombre'] ?? '');
        if (empty($nombre)) jsonResponse(['error' => 'Nombre requerido'], 400);
        $stmt = $db->prepare("INSERT INTO comunidades (nombre) VALUES (?)");
        $stmt->execute([$nombre]);
        jsonResponse(['id' => $db->lastInsertId(), 'nombre' => $nombre], 201);
        break;

    case 'PUT':
        $data = getInput();
        $id = $_GET['id'] ?? $data['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $nombre = trim($data['nombre'] ?? '');
        if (empty($nombre)) jsonResponse(['error' => 'Nombre requerido'], 400);
        $stmt = $db->prepare("UPDATE comunidades SET nombre = ? WHERE id = ?");
        $stmt->execute([$nombre, $id]);
        jsonResponse(['mensaje' => 'Actualizado correctamente']);
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $stmt = $db->prepare("UPDATE comunidades SET activo = 0 WHERE id = ?");
        $stmt->execute([$id]);
        jsonResponse(['mensaje' => 'Eliminado correctamente']);
        break;

    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

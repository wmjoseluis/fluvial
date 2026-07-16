<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

$rolesPermitidos = ['secretaria', 'llenador', 'motorista', 'administrador'];

function validarRolUsuario($rol, $rolesPermitidos) {
    if (!in_array($rol, $rolesPermitidos, true)) {
        jsonResponse(['error' => 'Rol no permitido'], 400);
    }
}

function usuarioPorId($db, $id) {
    $stmt = $db->prepare("SELECT id, nombre, usuario, rol, activo, created_at FROM usuarios WHERE id = ?");
    $stmt->execute([$id]);
    return $stmt->fetch();
}

switch ($method) {
    case 'GET':
        $stmt = $db->query("SELECT id, nombre, usuario, rol, activo, created_at FROM usuarios ORDER BY activo DESC, nombre ASC");
        jsonResponse($stmt->fetchAll());
        break;

    case 'POST':
        $data = getInput();
        $nombre = trim($data['nombre'] ?? '');
        $usuario = trim($data['usuario'] ?? '');
        $password = trim($data['password'] ?? '');
        $rol = trim($data['rol'] ?? '');

        if ($nombre === '' || $usuario === '' || $password === '' || $rol === '') {
            jsonResponse(['error' => 'Nombre, usuario, clave y rol son requeridos'], 400);
        }
        validarRolUsuario($rol, $rolesPermitidos);

        try {
            $stmt = $db->prepare("INSERT INTO usuarios (nombre, usuario, password, rol, activo) VALUES (?, ?, ?, ?, 1)");
            $stmt->execute([$nombre, $usuario, password_hash($password, PASSWORD_DEFAULT), $rol]);
            jsonResponse(usuarioPorId($db, $db->lastInsertId()), 201);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                jsonResponse(['error' => 'Ese usuario ya existe'], 409);
            }
            throw $e;
        }
        break;

    case 'PUT':
        $data = getInput();
        $id = $_GET['id'] ?? $data['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);

        $nombre = trim($data['nombre'] ?? '');
        $usuario = trim($data['usuario'] ?? '');
        $rol = trim($data['rol'] ?? '');
        $activo = isset($data['activo']) ? (intval($data['activo']) ? 1 : 0) : 1;
        $password = trim($data['password'] ?? '');

        if ($nombre === '' || $usuario === '' || $rol === '') {
            jsonResponse(['error' => 'Nombre, usuario y rol son requeridos'], 400);
        }
        validarRolUsuario($rol, $rolesPermitidos);

        try {
            if ($password !== '') {
                $stmt = $db->prepare("UPDATE usuarios SET nombre = ?, usuario = ?, rol = ?, activo = ?, password = ? WHERE id = ?");
                $stmt->execute([$nombre, $usuario, $rol, $activo, password_hash($password, PASSWORD_DEFAULT), $id]);
            } else {
                $stmt = $db->prepare("UPDATE usuarios SET nombre = ?, usuario = ?, rol = ?, activo = ? WHERE id = ?");
                $stmt->execute([$nombre, $usuario, $rol, $activo, $id]);
            }
            jsonResponse(usuarioPorId($db, $id));
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                jsonResponse(['error' => 'Ese usuario ya existe'], 409);
            }
            throw $e;
        }
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $stmt = $db->prepare("UPDATE usuarios SET activo = 0 WHERE id = ?");
        $stmt->execute([$id]);
        jsonResponse(['mensaje' => 'Usuario desactivado correctamente']);
        break;

    default:
        jsonResponse(['error' => 'Metodo no permitido'], 405);
}

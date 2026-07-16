<?php
require_once __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método no permitido'], 405);
}

$input = getInput();
$usuario = trim($input['usuario'] ?? '');
$password = trim($input['password'] ?? '');

if (empty($usuario) || empty($password)) {
    jsonResponse(['error' => 'Usuario y contraseña requeridos'], 400);
}

$db = getDB();
$stmt = $db->prepare("SELECT id, nombre, usuario, password, rol FROM usuarios WHERE usuario = ? AND activo = 1");
$stmt->execute([$usuario]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password'])) {
    jsonResponse(['error' => 'Credenciales inválidas'], 401);
}

jsonResponse([
    'id' => $user['id'],
    'nombre' => $user['nombre'],
    'usuario' => $user['usuario'],
    'rol' => $user['rol']
]);

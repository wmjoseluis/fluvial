<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$password = password_hash('password', PASSWORD_BCRYPT);

$stmt = $db->prepare("UPDATE usuarios SET password = ?");
$stmt->execute([$password]);

echo "Contraseñas actualizadas. Hash: " . $password . "\n";
echo "Usa 'password' para todos los usuarios.\n";

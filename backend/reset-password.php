<?php
require_once __DIR__ . '/config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo "<h2>Restablecer contraseña</h2>
    <form method='POST'>
        <label>Usuario: <input type='text' name='usuario' required></label><br><br>
        <label>Nueva contraseña: <input type='text' name='password' required></label><br><br>
        <button type='submit'>Cambiar</button>
    </form>";
    exit;
}

$usuario = trim($_POST['usuario']);
$password = trim($_POST['password']);

if (empty($usuario) || empty($password)) {
    die("Completa todos los campos");
}

$hash = password_hash($password, PASSWORD_BCRYPT);
$db = getDB();
$stmt = $db->prepare("UPDATE usuarios SET password = ? WHERE usuario = ?");
$stmt->execute([$hash, $usuario]);

if ($stmt->rowCount() > 0) {
    echo "✅ Contraseña actualizada para <strong>$usuario</strong>. Nueva contraseña: <strong>$password</strong>";
} else {
    echo "❌ Usuario '$usuario' no encontrado";
}

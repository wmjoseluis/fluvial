<?php
$url = 'http://localhost/fluvial/backend/api/login.php';
$data = json_encode(['usuario' => 'admin', 'password' => 'password']);
$opts = ['http' => ['method' => 'POST', 'header' => 'Content-Type: application/json', 'content' => $data]];
$ctx = stream_context_create($opts);
$result = file_get_contents($url, false, $ctx);
echo $result === false ? 'Error de conexion' : $result;

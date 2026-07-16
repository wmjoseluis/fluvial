<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

if ($method !== 'GET') {
    jsonResponse(['error' => 'Metodo no permitido'], 405);
}

$desde = $_GET['desde'] ?? null;
$hasta = $_GET['hasta'] ?? null;
$where = [];
$params = [];

if ($desde) {
    $where[] = 'v.fecha >= ?';
    $params[] = $desde;
}
if ($hasta) {
    $where[] = 'v.fecha <= ?';
    $params[] = $hasta;
}

$whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

$stmt = $db->prepare("SELECT COUNT(*) AS total_viajes,
        SUM(CASE WHEN v.estado = 'finalizado' THEN 1 ELSE 0 END) AS viajes_finalizados,
        SUM(CASE WHEN v.estado = 'programado' THEN 1 ELSE 0 END) AS viajes_programados,
        SUM(CASE WHEN v.estado = 'en_curso' THEN 1 ELSE 0 END) AS viajes_en_curso
    FROM viajes v $whereSql");
$stmt->execute($params);
$viajes = $stmt->fetch();

$stmt = $db->prepare("SELECT COUNT(*) AS total_pasajeros,
        COALESCE(SUM(CASE WHEN p.forma_pago <> 'pendiente' THEN p.precio ELSE 0 END),0) AS ingresos_pasajes,
        COALESCE(SUM(CASE WHEN p.forma_pago = 'pendiente' THEN p.precio ELSE 0 END),0) AS pendiente_cobro,
        COALESCE(SUM(p.peso),0) AS peso_pasajeros
    FROM pasajeros p
    JOIN viajes v ON p.viaje_id = v.id
    $whereSql");
$stmt->execute($params);
$pasajerosResumen = $stmt->fetch();

$stmt = $db->prepare("SELECT COUNT(*) AS total_encomiendas,
        COALESCE(SUM(e.peso),0) AS peso_encomiendas
    FROM encomiendas e
    JOIN viajes v ON e.viaje_id = v.id
    $whereSql");
$stmt->execute($params);
$encomiendasResumen = $stmt->fetch();

$stmt = $db->prepare("SELECT COALESCE(NULLIF(p.nombres,''), per.nombres, 'Sin nombre') AS nombre,
        COALESCE(NULLIF(p.dni,''), per.dni, '') AS dni,
        COUNT(*) AS viajes,
        COALESCE(SUM(CASE WHEN p.forma_pago <> 'pendiente' THEN p.precio ELSE 0 END),0) AS total_pagado
    FROM pasajeros p
    JOIN viajes v ON p.viaje_id = v.id
    LEFT JOIN personas per ON p.persona_id = per.id
    $whereSql
    GROUP BY COALESCE(p.persona_id, p.dni, p.nombres), nombre, dni
    ORDER BY viajes DESC, total_pagado DESC
    LIMIT 10");
$stmt->execute($params);
$pasajerosFrecuentes = $stmt->fetchAll();

$stmt = $db->prepare("SELECT comunidad, SUM(total) AS total
    FROM (
        SELECT p.procedencia AS comunidad, COUNT(*) AS total
        FROM pasajeros p
        JOIN viajes v ON p.viaje_id = v.id
        $whereSql
        GROUP BY p.procedencia
        UNION ALL
        SELECT p.destino AS comunidad, COUNT(*) AS total
        FROM pasajeros p
        JOIN viajes v ON p.viaje_id = v.id
        $whereSql
        GROUP BY p.destino
    ) x
    WHERE comunidad IS NOT NULL AND comunidad <> ''
    GROUP BY comunidad
    ORDER BY total DESC
    LIMIT 10");
$stmt->execute(array_merge($params, $params));
$comunidades = $stmt->fetchAll();

$stmt = $db->prepare("SELECT r.nombre AS ruta, v.sentido, COUNT(*) AS viajes
    FROM viajes v
    JOIN rutas r ON v.ruta_id = r.id
    $whereSql
    GROUP BY r.nombre, v.sentido
    ORDER BY viajes DESC
    LIMIT 10");
$stmt->execute($params);
$rutas = $stmt->fetchAll();

$stmt = $db->prepare("SELECT p.procedencia, p.destino, COUNT(*) AS pasajeros, COALESCE(SUM(CASE WHEN p.forma_pago <> 'pendiente' THEN p.precio ELSE 0 END),0) AS ingresos
    FROM pasajeros p
    JOIN viajes v ON p.viaje_id = v.id
    $whereSql
    GROUP BY p.procedencia, p.destino
    ORDER BY pasajeros DESC, ingresos DESC
    LIMIT 10");
$stmt->execute($params);
$tramos = $stmt->fetchAll();

$stmt = $db->prepare("SELECT COALESCE(p.forma_pago, 'pendiente') AS forma_pago,
        COUNT(*) AS pasajeros,
        COALESCE(SUM(p.precio),0) AS total
    FROM pasajeros p
    JOIN viajes v ON p.viaje_id = v.id
    $whereSql
    GROUP BY COALESCE(p.forma_pago, 'pendiente')
    ORDER BY total DESC");
$stmt->execute($params);
$pagos = $stmt->fetchAll();

jsonResponse([
    'resumen' => [
        'viajes' => $viajes,
        'pasajeros' => $pasajerosResumen,
        'encomiendas' => $encomiendasResumen
    ],
    'pasajeros_frecuentes' => $pasajerosFrecuentes,
    'comunidades' => $comunidades,
    'rutas' => $rutas,
    'tramos' => $tramos,
    'pagos' => $pagos
]);

<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

function normalizarParadasRuta($data, $origen, $destino) {
    $paradas = $data['paradas'] ?? [];
    if (is_string($paradas)) {
        $paradas = preg_split('/\r\n|\r|\n|,/', $paradas);
    }
    if (!is_array($paradas)) {
        $paradas = [];
    }
    $paradas = array_map(function($p) { return trim((string)$p); }, $paradas);
    $paradas = array_values(array_filter($paradas, function($p) { return $p !== ''; }));
    array_unshift($paradas, $origen);
    $paradas[] = $destino;

    $resultado = [];
    foreach ($paradas as $p) {
        if (!in_array($p, $resultado, true)) {
            $resultado[] = $p;
        }
    }
    return $resultado;
}

function guardarParadasRuta($db, $ruta_id, $paradas) {
    $db->prepare("DELETE FROM ruta_paradas WHERE ruta_id = ?")->execute([$ruta_id]);
    $stmt = $db->prepare("INSERT INTO ruta_paradas (ruta_id, nombre, orden) VALUES (?, ?, ?)");
    foreach ($paradas as $i => $nombre) {
        $stmt->execute([$ruta_id, $nombre, $i + 1]);
    }
}

function normalizarTarifasRuta($data) {
    $tarifas = $data['tarifas'] ?? [];
    if (!is_array($tarifas)) {
        return [];
    }
    $resultado = [];
    foreach ($tarifas as $tarifa) {
        if (!is_array($tarifa)) continue;
        $origen = trim((string)($tarifa['origen'] ?? ''));
        $destino = trim((string)($tarifa['destino'] ?? ''));
        $precio = $tarifa['precio'] ?? '';
        if ($origen === '' || $destino === '' || $origen === $destino || $precio === '' || !is_numeric($precio)) {
            continue;
        }
        $resultado[] = [
            'origen' => $origen,
            'destino' => $destino,
            'precio' => number_format((float)$precio, 2, '.', '')
        ];
    }
    return $resultado;
}

function guardarTarifasRuta($db, $ruta_id, $tarifas) {
    $db->prepare("DELETE FROM ruta_tarifas WHERE ruta_id = ?")->execute([$ruta_id]);
    if (empty($tarifas)) return;
    $stmt = $db->prepare("INSERT INTO ruta_tarifas (ruta_id, origen, destino, precio) VALUES (?, ?, ?, ?)");
    foreach ($tarifas as $tarifa) {
        $stmt->execute([$ruta_id, $tarifa['origen'], $tarifa['destino'], $tarifa['precio']]);
    }
}

function asegurarComunidadesRuta($db, $paradas) {
    $stmt = $db->prepare("INSERT IGNORE INTO comunidades (nombre) VALUES (?)");
    foreach ($paradas as $nombre) {
        if (trim($nombre) !== '') {
            $stmt->execute([trim($nombre)]);
        }
    }
}

switch ($method) {
    case 'GET':
        $stmt = $db->query("SELECT id, nombre, origen, destino FROM rutas WHERE activo = 1 ORDER BY nombre ASC");
        $rutas = $stmt->fetchAll();
        if ($rutas) {
            $ids = array_column($rutas, 'id');
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $stmtParadas = $db->prepare("SELECT ruta_id, nombre FROM ruta_paradas WHERE ruta_id IN ($placeholders) ORDER BY ruta_id, orden");
            $stmtParadas->execute($ids);
            $porRuta = [];
            foreach ($stmtParadas->fetchAll() as $parada) {
                $porRuta[$parada['ruta_id']][] = $parada['nombre'];
            }
            foreach ($rutas as &$ruta) {
                $ruta['paradas'] = $porRuta[$ruta['id']] ?? [$ruta['origen'], $ruta['destino']];
            }
            $stmtTarifas = $db->prepare("SELECT ruta_id, origen, destino, precio FROM ruta_tarifas WHERE ruta_id IN ($placeholders) AND activo = 1 ORDER BY origen, destino");
            $stmtTarifas->execute($ids);
            $tarifasPorRuta = [];
            foreach ($stmtTarifas->fetchAll() as $tarifa) {
                $tarifasPorRuta[$tarifa['ruta_id']][] = [
                    'origen' => $tarifa['origen'],
                    'destino' => $tarifa['destino'],
                    'precio' => $tarifa['precio']
                ];
            }
            foreach ($rutas as &$ruta) {
                $ruta['tarifas'] = $tarifasPorRuta[$ruta['id']] ?? [];
            }
        }
        jsonResponse($rutas);
        break;

    case 'POST':
        $data = getInput();
        $nombre = trim($data['nombre'] ?? '');
        $origen = trim($data['origen'] ?? '');
        $destino = trim($data['destino'] ?? '');
        if (empty($nombre) || empty($origen) || empty($destino)) {
            jsonResponse(['error' => 'Nombre, origen y destino requeridos'], 400);
        }
        $paradas = normalizarParadasRuta($data, $origen, $destino);
        $tarifas = normalizarTarifasRuta($data);
        $stmt = $db->prepare("INSERT INTO rutas (nombre, origen, destino) VALUES (?, ?, ?)");
        $stmt->execute([$nombre, $origen, $destino]);
        $id = $db->lastInsertId();
        asegurarComunidadesRuta($db, $paradas);
        guardarParadasRuta($db, $id, $paradas);
        guardarTarifasRuta($db, $id, $tarifas);
        jsonResponse(['id' => $id, 'nombre' => $nombre, 'paradas' => $paradas, 'tarifas' => $tarifas], 201);
        break;

    case 'PUT':
        $data = getInput();
        $id = $_GET['id'] ?? $data['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $nombre = trim($data['nombre'] ?? '');
        $origen = trim($data['origen'] ?? '');
        $destino = trim($data['destino'] ?? '');
        if (empty($nombre) || empty($origen) || empty($destino)) {
            jsonResponse(['error' => 'Nombre, origen y destino requeridos'], 400);
        }
        $paradas = normalizarParadasRuta($data, $origen, $destino);
        $tarifas = normalizarTarifasRuta($data);
        $stmt = $db->prepare("UPDATE rutas SET nombre = ?, origen = ?, destino = ? WHERE id = ?");
        $stmt->execute([$nombre, $origen, $destino, $id]);
        asegurarComunidadesRuta($db, $paradas);
        guardarParadasRuta($db, $id, $paradas);
        guardarTarifasRuta($db, $id, $tarifas);
        jsonResponse(['mensaje' => 'Actualizado correctamente']);
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $stmt = $db->prepare("UPDATE rutas SET activo = 0 WHERE id = ?");
        $stmt->execute([$id]);
        jsonResponse(['mensaje' => 'Eliminado correctamente']);
        break;

    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

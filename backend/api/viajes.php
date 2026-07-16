<?php
require_once __DIR__ . '/../config/database.php';

date_default_timezone_set('America/Bogota');

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

function validarProgramacionViaje($fecha, $hora_salida = null) {
    $tz = new DateTimeZone('America/Bogota');
    $fechaViaje = DateTime::createFromFormat('!Y-m-d', (string)$fecha, $tz);
    if (!$fechaViaje || $fechaViaje->format('Y-m-d') !== $fecha) {
        jsonResponse(['error' => 'Fecha de viaje invalida'], 400);
    }

    $ahora = new DateTime('now', $tz);
    $hoy = new DateTime('today', $tz);

    if (empty($hora_salida)) {
        jsonResponse(['error' => 'Selecciona la hora de salida'], 400);
    }

    $horaTexto = substr((string)$hora_salida, 0, 5);
    $salida = DateTime::createFromFormat('Y-m-d H:i', $fecha . ' ' . $horaTexto, $tz);
    if (!$salida || $salida->format('Y-m-d H:i') !== $fecha . ' ' . $horaTexto) {
        jsonResponse(['error' => 'Hora de salida invalida'], 400);
    }

    if ($fechaViaje < $hoy) {
        jsonResponse(['error' => 'No puedes programar un viaje en una fecha pasada'], 400);
    }

    if ($fechaViaje->format('Y-m-d') === $hoy->format('Y-m-d')) {
        if ($salida <= $ahora) {
            jsonResponse(['error' => 'No puedes programar un viaje en una hora que ya paso'], 400);
        }
    }
}

function agregarParadasViajes($db, &$viajes) {
    if (empty($viajes)) return;
    $ids = array_values(array_unique(array_filter(array_column($viajes, 'ruta_id'))));
    if (empty($ids)) return;
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $stmt = $db->prepare("SELECT ruta_id, nombre FROM ruta_paradas WHERE ruta_id IN ($placeholders) ORDER BY ruta_id, orden");
    $stmt->execute($ids);
    $porRuta = [];
    foreach ($stmt->fetchAll() as $parada) {
        $porRuta[$parada['ruta_id']][] = $parada['nombre'];
    }
    foreach ($viajes as &$viaje) {
        $paradas = $porRuta[$viaje['ruta_id']] ?? [$viaje['origen'], $viaje['destino']];
        if (($viaje['sentido'] ?? 'ida') === 'retorno') {
            $paradas = array_reverse($paradas);
        }
        $viaje['paradas'] = $paradas;
    }
    $stmtTarifas = $db->prepare("SELECT ruta_id, origen, destino, precio FROM ruta_tarifas WHERE ruta_id IN ($placeholders) AND activo = 1");
    $stmtTarifas->execute($ids);
    $tarifasPorRuta = [];
    foreach ($stmtTarifas->fetchAll() as $tarifa) {
        $tarifasPorRuta[$tarifa['ruta_id']][] = [
            'origen' => $tarifa['origen'],
            'destino' => $tarifa['destino'],
            'precio' => $tarifa['precio']
        ];
    }
    foreach ($viajes as &$viaje) {
        $viaje['tarifas'] = $tarifasPorRuta[$viaje['ruta_id']] ?? [];
    }
}

switch ($method) {
    case 'GET':
        $id = $_GET['id'] ?? null;
        if ($id) {
            $stmt = $db->prepare("SELECT v.*, e.nombre AS embarcacion, e.capacidad_peso, e.capacidad_asientos, e.tarjeta_propiedad,
                p.nombres AS motorista_nombre, p.dni AS motorista_dni, p.licencia AS motorista_licencia, p.clase AS motorista_clase,
                r.nombre AS ruta, r.origen, r.destino,
                u.nombre AS registrado_por_nombre
                FROM viajes v 
                JOIN embarcaciones e ON v.embarcacion_id = e.id
                LEFT JOIN personas p ON e.motorista_id = p.id
                JOIN rutas r ON v.ruta_id = r.id
                LEFT JOIN usuarios u ON v.registrado_por = u.id
                WHERE v.id = ?");
            $stmt->execute([$id]);
            $viaje = $stmt->fetch();
            if (!$viaje) jsonResponse(['error' => 'Viaje no encontrado'], 404);
            $stmt = $db->prepare("SELECT COUNT(*) AS total, COALESCE(SUM(peso),0) AS peso_total, COALESCE(SUM(CASE WHEN forma_pago <> 'pendiente' THEN precio ELSE 0 END),0) AS total_ingresos FROM pasajeros WHERE viaje_id = ?");
            $stmt->execute([$id]);
            $pasajeros = $stmt->fetch();
            $stmt = $db->prepare("SELECT COUNT(*) AS total, COALESCE(SUM(peso),0) AS peso_total FROM encomiendas WHERE viaje_id = ?");
            $stmt->execute([$id]);
            $encomiendas = $stmt->fetch();
            $viaje['resumen'] = [
                'pasajeros' => $pasajeros,
                'encomiendas' => $encomiendas
            ];
            $tmp = [$viaje];
            agregarParadasViajes($db, $tmp);
            $viaje = $tmp[0];
            jsonResponse($viaje);
        }
        $stmt = $db->query("SELECT v.*, e.nombre AS embarcacion, e.capacidad_peso, e.capacidad_asientos, e.tarjeta_propiedad,
            p.nombres AS motorista_nombre, p.dni AS motorista_dni, p.licencia AS motorista_licencia, p.clase AS motorista_clase,
            r.nombre AS ruta, r.origen, r.destino,
            u.nombre AS registrado_por_nombre,
            (SELECT COUNT(*) FROM pasajeros WHERE viaje_id = v.id) AS total_pasajeros,
            (SELECT COUNT(*) FROM encomiendas WHERE viaje_id = v.id) AS total_encomiendas
            FROM viajes v 
            JOIN embarcaciones e ON v.embarcacion_id = e.id
            LEFT JOIN personas p ON e.motorista_id = p.id
            JOIN rutas r ON v.ruta_id = r.id
            LEFT JOIN usuarios u ON v.registrado_por = u.id
            ORDER BY v.fecha DESC, v.hora_salida DESC");
        $viajes = $stmt->fetchAll();
        agregarParadasViajes($db, $viajes);
        jsonResponse($viajes);
        break;

    case 'POST':
        $data = getInput();
        $required = ['embarcacion_id', 'ruta_id', 'fecha'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                jsonResponse(['error' => "Campo '$field' requerido"], 400);
            }
        }
        validarProgramacionViaje($data['fecha'], $data['hora_salida'] ?? null);
        $sentido = ($data['sentido'] ?? 'ida') === 'retorno' ? 'retorno' : 'ida';
        $stmt = $db->prepare("INSERT INTO viajes (embarcacion_id, ruta_id, sentido, fecha, hora_salida, estado, observacion, registrado_por) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $data['embarcacion_id'],
            $data['ruta_id'],
            $sentido,
            $data['fecha'],
            $data['hora_salida'] ?? null,
            $data['estado'] ?? 'programado',
            $data['observacion'] ?? null,
            $data['registrado_por'] ?? null
        ]);
        $id = $db->lastInsertId();
        $stmt = $db->prepare("SELECT v.*, e.nombre AS embarcacion, e.capacidad_peso, e.capacidad_asientos, e.tarjeta_propiedad,
            p.nombres AS motorista_nombre, p.dni AS motorista_dni, p.licencia AS motorista_licencia, p.clase AS motorista_clase,
            r.nombre AS ruta, r.origen, r.destino
            FROM viajes v JOIN embarcaciones e ON v.embarcacion_id = e.id
            LEFT JOIN personas p ON e.motorista_id = p.id
            JOIN rutas r ON v.ruta_id = r.id WHERE v.id = ?");
        $stmt->execute([$id]);
        $viaje = $stmt->fetch();
        $tmp = [$viaje];
        agregarParadasViajes($db, $tmp);
        jsonResponse($tmp[0], 201);
        break;

    case 'PUT':
        $data = getInput();
        $id = $_GET['id'] ?? $data['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        if (array_key_exists('fecha', $data) || array_key_exists('hora_salida', $data)) {
            $stmt = $db->prepare("SELECT fecha, hora_salida FROM viajes WHERE id = ?");
            $stmt->execute([$id]);
            $actual = $stmt->fetch();
            if (!$actual) jsonResponse(['error' => 'Viaje no encontrado'], 404);
            $fechaValidar = array_key_exists('fecha', $data) ? $data['fecha'] : $actual['fecha'];
            $horaValidar = array_key_exists('hora_salida', $data) ? $data['hora_salida'] : $actual['hora_salida'];
            validarProgramacionViaje($fechaValidar, $horaValidar);
        }
        $fields = [];
        $values = [];
        foreach (['embarcacion_id', 'ruta_id', 'sentido', 'fecha', 'hora_salida', 'estado', 'observacion'] as $f) {
            if (isset($data[$f])) {
                if ($f === 'sentido') {
                    $data[$f] = $data[$f] === 'retorno' ? 'retorno' : 'ida';
                }
                $fields[] = "$f=?";
                $values[] = $data[$f];
            }
        }
        if (empty($fields)) jsonResponse(['error' => 'Sin datos para actualizar'], 400);
        $values[] = $id;
        $stmt = $db->prepare("UPDATE viajes SET " . implode(',', $fields) . " WHERE id=?");
        $stmt->execute($values);
        jsonResponse(['mensaje' => 'Actualizado correctamente']);
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $db->prepare("DELETE FROM pasajeros WHERE viaje_id = ?")->execute([$id]);
        $db->prepare("DELETE FROM encomiendas WHERE viaje_id = ?")->execute([$id]);
        $stmt = $db->prepare("DELETE FROM viajes WHERE id = ?");
        $stmt->execute([$id]);
        if ($stmt->rowCount() === 0) jsonResponse(['error' => 'No encontrado'], 404);
        jsonResponse(['mensaje' => 'Viaje eliminado correctamente']);
        break;

    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

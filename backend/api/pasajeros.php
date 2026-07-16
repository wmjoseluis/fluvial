<?php
require_once __DIR__ . '/../config/database.php';

date_default_timezone_set('America/Bogota');

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

function validarTramoPasajero($db, $viaje_id, $procedencia, $destino) {
    if (empty($procedencia)) {
        jsonResponse(['error' => 'Procedencia requerida'], 400);
    }
    if (empty($destino)) {
        jsonResponse(['error' => 'Destino requerido'], 400);
    }
    if ($procedencia === $destino) {
        jsonResponse(['error' => 'La procedencia y el destino no pueden ser iguales'], 400);
    }

    $stmt = $db->prepare("SELECT r.origen, r.destino, v.sentido, rp.nombre
        FROM viajes v
        JOIN rutas r ON v.ruta_id = r.id
        LEFT JOIN ruta_paradas rp ON rp.ruta_id = r.id
        WHERE v.id = ?
        ORDER BY rp.orden");
    $stmt->execute([$viaje_id]);
    $rows = $stmt->fetchAll();
    if (!$rows) {
        jsonResponse(['error' => 'Viaje no encontrado'], 404);
    }

    $paradas = [];
    foreach ($rows as $row) {
        if (!empty($row['nombre'])) $paradas[] = $row['nombre'];
    }
    if (empty($paradas)) {
        $paradas = [$rows[0]['origen'], $rows[0]['destino']];
    }
    if (($rows[0]['sentido'] ?? 'ida') === 'retorno') {
        $paradas = array_reverse($paradas);
    }

    if (count($paradas) <= 2) {
        $stmt = $db->query("SELECT nombre FROM comunidades WHERE activo = 1");
        $permitidos = [$rows[0]['origen'], $rows[0]['destino']];
        foreach ($stmt->fetchAll() as $comunidad) {
            $permitidos[] = $comunidad['nombre'];
        }
        $permitidos = array_values(array_unique(array_filter($permitidos)));
        if (!in_array($procedencia, $permitidos, true) || !in_array($destino, $permitidos, true)) {
            jsonResponse(['error' => 'La procedencia y el destino deben ser comunidades registradas'], 400);
        }
        return;
    }

    $origenIndex = array_search($procedencia, $paradas, true);
    $destinoIndex = array_search($destino, $paradas, true);
    if ($origenIndex === false || $destinoIndex === false) {
        jsonResponse(['error' => 'La procedencia y el destino deben pertenecer a la ruta del viaje'], 400);
    }
    if ($origenIndex >= $destinoIndex) {
        jsonResponse(['error' => 'El destino debe estar despues de la procedencia en la ruta'], 400);
    }
}

function actualizarEstadoEmbarquePasajero($db, $id, $data) {
    $estado = $data['estado_embarque'] ?? null;
    $permitidos = ['pendiente', 'embarcado', 'no_presento', 'bajado'];
    if (!in_array($estado, $permitidos, true)) {
        jsonResponse(['error' => 'Estado de embarque invalido'], 400);
    }

    $stmt = $db->prepare("SELECT id, punto_embarque, punto_embarque_real FROM pasajeros WHERE id = ?");
    $stmt->execute([$id]);
    $pasajero = $stmt->fetch();
    if (!$pasajero) {
        jsonResponse(['error' => 'Pasajero no encontrado'], 404);
    }

    $puntoReal = $data['punto_embarque_real'] ?? $pasajero['punto_embarque_real'] ?? $pasajero['punto_embarque'];
    $ahora = date('Y-m-d H:i:s');

    if ($estado === 'embarcado') {
        $stmt = $db->prepare("UPDATE pasajeros SET estado_embarque = ?, punto_embarque_real = ?, hora_embarque = COALESCE(hora_embarque, ?), hora_bajada = NULL WHERE id = ?");
        $stmt->execute([$estado, $puntoReal, $ahora, $id]);
    } elseif ($estado === 'bajado') {
        $stmt = $db->prepare("UPDATE pasajeros SET estado_embarque = ?, hora_bajada = COALESCE(hora_bajada, ?) WHERE id = ?");
        $stmt->execute([$estado, $ahora, $id]);
    } else {
        $stmt = $db->prepare("UPDATE pasajeros SET estado_embarque = ?, hora_embarque = NULL, hora_bajada = NULL WHERE id = ?");
        $stmt->execute([$estado, $id]);
    }

    jsonResponse(['mensaje' => 'Estado de embarque actualizado']);
}

switch ($method) {
    case 'GET':
        $dni = $_GET['dni'] ?? null;
        if ($dni) {
            $stmt = $db->prepare("SELECT p.*, per.nombres AS persona_nombres, per.dni AS persona_dni, per.edad AS persona_edad, per.apoderado_nombre AS persona_apoderado_nombre, per.apoderado_documento AS persona_apoderado_documento, u.nombre AS registrado_por_nombre 
                FROM pasajeros p 
                LEFT JOIN personas per ON p.persona_id = per.id
                LEFT JOIN usuarios u ON p.registrado_por = u.id 
                WHERE p.dni = ? OR per.dni = ?
                ORDER BY p.created_at DESC 
                LIMIT 1");
            $stmt->execute([$dni, $dni]);
            $result = $stmt->fetch();
            jsonResponse($result ?: null);
            break;
        }
        $viaje_id = $_GET['viaje_id'] ?? null;
        if ($viaje_id) {
            $stmt = $db->prepare("SELECT p.*, per.nombres AS persona_nombres, per.dni AS persona_dni, per.edad AS persona_edad, per.apoderado_nombre AS persona_apoderado_nombre, per.apoderado_documento AS persona_apoderado_documento, u.nombre AS registrado_por_nombre 
                FROM pasajeros p 
                LEFT JOIN personas per ON p.persona_id = per.id
                LEFT JOIN usuarios u ON p.registrado_por = u.id 
                WHERE p.viaje_id = ? 
                ORDER BY p.created_at ASC");
            $stmt->execute([$viaje_id]);
        } else {
            $stmt = $db->query("SELECT p.*, per.nombres AS persona_nombres, per.dni AS persona_dni, per.edad AS persona_edad, per.apoderado_nombre AS persona_apoderado_nombre, per.apoderado_documento AS persona_apoderado_documento, u.nombre AS registrado_por_nombre 
                FROM pasajeros p 
                LEFT JOIN personas per ON p.persona_id = per.id
                LEFT JOIN usuarios u ON p.registrado_por = u.id 
                ORDER BY p.created_at DESC");
        }
        jsonResponse($stmt->fetchAll());
        break;

    case 'POST':
        $data = getInput();
        $required = ['viaje_id', 'procedencia', 'destino'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                jsonResponse(['error' => "Campo '$field' requerido"], 400);
            }
        }
        validarTramoPasajero($db, $data['viaje_id'], $data['procedencia'] ?? null, $data['destino'] ?? null);
        if (empty($data['nombres']) && empty($data['persona_id'])) {
            jsonResponse(['error' => "Debes proporcionar nombres o una persona_id"], 400);
        }
        $asiento_numero = isset($data['asiento_numero']) && $data['asiento_numero'] !== '' ? intval($data['asiento_numero']) : null;
        if ($asiento_numero !== null) {
            $stmt = $db->prepare("SELECT e.capacidad_asientos FROM viajes v JOIN embarcaciones e ON v.embarcacion_id = e.id WHERE v.id = ?");
            $stmt->execute([$data['viaje_id']]);
            $capacidad = $stmt->fetch();
            $capacidad_asientos = ($capacidad && $capacidad['capacidad_asientos']) ? intval($capacidad['capacidad_asientos']) : 15;
            if ($asiento_numero < 1 || $asiento_numero > $capacidad_asientos) {
                jsonResponse(['error' => 'El asiento seleccionado no existe en esta embarcación'], 400);
            }
            $stmt = $db->prepare("SELECT id FROM pasajeros WHERE viaje_id = ? AND asiento_numero = ?");
            $stmt->execute([$data['viaje_id'], $asiento_numero]);
            if ($stmt->fetch()) {
                jsonResponse(['error' => 'Este asiento ya está ocupado en el viaje'], 400);
            }
        }
        $persona_id = $data['persona_id'] ?? null;
        if (!$persona_id && !empty($data['nombres'])) {
            $stmt = $db->prepare("INSERT INTO personas (nombres, dni, edad, apoderado_nombre, apoderado_documento) VALUES (?, ?, ?, ?, ?)");
            $stmt->execute([
                $data['nombres'],
                $data['dni'] ?? null,
                isset($data['edad']) ? intval($data['edad']) : null,
                $data['apoderado_nombre'] ?? null,
                $data['apoderado_documento'] ?? null
            ]);
            $persona_id = $db->lastInsertId();
        }
        if ($persona_id) {
            $stmt = $db->prepare("SELECT id FROM pasajeros WHERE viaje_id = ? AND persona_id = ?");
            $stmt->execute([$data['viaje_id'], $persona_id]);
            if ($stmt->fetch()) {
                jsonResponse(['error' => 'Esta persona ya está registrada como pasajero en este viaje'], 400);
            }
        } elseif (!empty($data['dni'])) {
            $stmt = $db->prepare("SELECT id FROM pasajeros WHERE viaje_id = ? AND dni = ?");
            $stmt->execute([$data['viaje_id'], $data['dni']]);
            if ($stmt->fetch()) {
                jsonResponse(['error' => 'Ya existe un pasajero registrado con ese DNI en este viaje'], 400);
            }
        }
        $formasPago = ['efectivo', 'yape', 'tarjeta', 'transferencia', 'pendiente'];
        $formaPago = $data['forma_pago'] ?? 'pendiente';
        if (!in_array($formaPago, $formasPago, true)) {
            jsonResponse(['error' => 'Forma de pago invalida'], 400);
        }
        $stmt = $db->prepare("INSERT INTO pasajeros (viaje_id, persona_id, nombres, dni, edad, apoderado_nombre, apoderado_documento, ocupacion, peso, precio, forma_pago, procedencia, destino, punto_embarque, asiento_numero, registrado_por) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $data['viaje_id'],
            $persona_id,
            $data['nombres'] ?? null,
            $data['dni'] ?? null,
            isset($data['edad']) ? intval($data['edad']) : null,
            $data['apoderado_nombre'] ?? null,
            $data['apoderado_documento'] ?? null,
            $data['ocupacion'] ?? null,
            $data['peso'] ?? null,
            $data['precio'] ?? null,
            $formaPago,
            $data['procedencia'] ?? null,
            $data['destino'],
            $data['punto_embarque'] ?? null,
            $asiento_numero,
            $data['registrado_por'] ?? null
        ]);
        $id = $db->lastInsertId();
        $stmt = $db->prepare("SELECT p.*, per.nombres AS persona_nombres, per.dni AS persona_dni, per.edad AS persona_edad, per.apoderado_nombre AS persona_apoderado_nombre, per.apoderado_documento AS persona_apoderado_documento, u.nombre AS registrado_por_nombre 
            FROM pasajeros p LEFT JOIN personas per ON p.persona_id = per.id LEFT JOIN usuarios u ON p.registrado_por = u.id WHERE p.id = ?");
        $stmt->execute([$id]);
        $result = $stmt->fetch();
        $advertencia = verificarCapacidadEmbarcacion($db, $data['viaje_id']);
        if ($advertencia) $result['advertencia'] = $advertencia;
        jsonResponse($result, 201);
        break;

    case 'PUT':
        $data = getInput();
        $id = $_GET['id'] ?? $data['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        if (array_key_exists('estado_embarque', $data)) {
            actualizarEstadoEmbarquePasajero($db, $id, $data);
        }
        $stmt = $db->prepare("SELECT viaje_id, persona_id FROM pasajeros WHERE id = ?");
        $stmt->execute([$id]);
        $old = $stmt->fetch();
        $viaje_id = $old ? $old['viaje_id'] : null;
        if ($viaje_id) {
            validarTramoPasajero($db, $viaje_id, $data['procedencia'] ?? null, $data['destino'] ?? null);
        }
        $asiento_numero = isset($data['asiento_numero']) && $data['asiento_numero'] !== '' ? intval($data['asiento_numero']) : null;
        if ($viaje_id && $asiento_numero !== null) {
            $stmt = $db->prepare("SELECT e.capacidad_asientos FROM viajes v JOIN embarcaciones e ON v.embarcacion_id = e.id WHERE v.id = ?");
            $stmt->execute([$viaje_id]);
            $capacidad = $stmt->fetch();
            $capacidad_asientos = ($capacidad && $capacidad['capacidad_asientos']) ? intval($capacidad['capacidad_asientos']) : 15;
            if ($asiento_numero < 1 || $asiento_numero > $capacidad_asientos) {
                jsonResponse(['error' => 'El asiento seleccionado no existe en esta embarcación'], 400);
            }
            $stmt = $db->prepare("SELECT id FROM pasajeros WHERE viaje_id = ? AND asiento_numero = ? AND id != ?");
            $stmt->execute([$viaje_id, $asiento_numero, $id]);
            if ($stmt->fetch()) {
                jsonResponse(['error' => 'Este asiento ya está ocupado en el viaje'], 400);
            }
        }

        $persona_id = $data['persona_id'] ?? $old['persona_id'] ?? null;
        if (!$persona_id && !empty($data['nombres'])) {
            $stmt = $db->prepare("INSERT INTO personas (nombres, dni, edad, apoderado_nombre, apoderado_documento) VALUES (?, ?, ?, ?, ?)");
            $stmt->execute([
                $data['nombres'],
                $data['dni'] ?? null,
                isset($data['edad']) ? intval($data['edad']) : null,
                $data['apoderado_nombre'] ?? null,
                $data['apoderado_documento'] ?? null
            ]);
            $persona_id = $db->lastInsertId();
        }
        if ($persona_id) {
            $stmt = $db->prepare("SELECT id FROM pasajeros WHERE viaje_id = ? AND persona_id = ? AND id != ?");
            $stmt->execute([$viaje_id, $persona_id, $id]);
            if ($stmt->fetch()) {
                jsonResponse(['error' => 'Esta persona ya está registrada como pasajero en este viaje'], 400);
            }
        } elseif (!empty($data['dni'])) {
            $stmt = $db->prepare("SELECT id FROM pasajeros WHERE viaje_id = ? AND dni = ? AND id != ?");
            $stmt->execute([$viaje_id, $data['dni'], $id]);
            if ($stmt->fetch()) {
                jsonResponse(['error' => 'Ya existe un pasajero registrado con ese DNI en este viaje'], 400);
            }
        }
        $formasPago = ['efectivo', 'yape', 'tarjeta', 'transferencia', 'pendiente'];
        $formaPago = $data['forma_pago'] ?? 'pendiente';
        if (!in_array($formaPago, $formasPago, true)) {
            jsonResponse(['error' => 'Forma de pago invalida'], 400);
        }
        $stmt = $db->prepare("UPDATE pasajeros SET persona_id=?, nombres=?, dni=?, edad=?, apoderado_nombre=?, apoderado_documento=?, ocupacion=?, peso=?, precio=?, forma_pago=?, procedencia=?, destino=?, punto_embarque=?, asiento_numero=? WHERE id=?");
        $stmt->execute([
            $persona_id,
            $data['nombres'] ?? null,
            $data['dni'] ?? null,
            isset($data['edad']) ? intval($data['edad']) : null,
            $data['apoderado_nombre'] ?? null,
            $data['apoderado_documento'] ?? null,
            $data['ocupacion'] ?? null,
            $data['peso'] ?? null,
            $data['precio'] ?? null,
            $formaPago,
            $data['procedencia'] ?? null,
            $data['destino'],
            $data['punto_embarque'] ?? null,
            $asiento_numero,
            $id
        ]);
        $result = ['mensaje' => 'Actualizado correctamente'];
        if ($viaje_id) {
            $advertencia = verificarCapacidadEmbarcacion($db, $viaje_id);
            if ($advertencia) $result['advertencia'] = $advertencia;
        }
        jsonResponse($result);
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $stmt = $db->prepare("DELETE FROM pasajeros WHERE id = ?");
        $stmt->execute([$id]);
        jsonResponse(['mensaje' => 'Eliminado correctamente']);
        break;

    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

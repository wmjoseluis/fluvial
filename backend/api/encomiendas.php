<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        $destinatario = $_GET['destinatario'] ?? null;
        if ($destinatario) {
            $stmt = $db->prepare("SELECT e.*, per.nombres AS persona_nombres, per.dni AS persona_dni, u.nombre AS registrado_por_nombre 
                FROM encomiendas e 
                LEFT JOIN personas per ON e.persona_id = per.id
                LEFT JOIN usuarios u ON e.registrado_por = u.id 
                WHERE e.destinatario LIKE ? OR e.dni = ?
                ORDER BY e.created_at DESC 
                LIMIT 1");
            $stmt->execute(["%$destinatario%", $destinatario]);
            $result = $stmt->fetch();
            if ($result) {
                jsonResponse($result);
                break;
            }
            if (ctype_digit($destinatario)) {
                $stmt = $db->prepare("SELECT id, nombres, dni FROM personas WHERE dni = ? LIMIT 1");
                $stmt->execute([$destinatario]);
                $persona = $stmt->fetch();
                if ($persona) {
                    jsonResponse([
                        'destinatario' => $persona['nombres'],
                        'dni' => $persona['dni'],
                        'persona_id' => $persona['id']
                    ]);
                    break;
                }
            }
            jsonResponse(null);
            break;
        }
        $viaje_id = $_GET['viaje_id'] ?? null;
        if ($viaje_id) {
            $stmt = $db->prepare("SELECT e.*, per.nombres AS persona_nombres, per.dni AS persona_dni, u.nombre AS registrado_por_nombre 
                FROM encomiendas e 
                LEFT JOIN personas per ON e.persona_id = per.id
                LEFT JOIN usuarios u ON e.registrado_por = u.id 
                WHERE e.viaje_id = ? 
                ORDER BY e.created_at ASC");
            $stmt->execute([$viaje_id]);
        } else {
            $stmt = $db->query("SELECT e.*, per.nombres AS persona_nombres, per.dni AS persona_dni, u.nombre AS registrado_por_nombre 
                FROM encomiendas e 
                LEFT JOIN personas per ON e.persona_id = per.id
                LEFT JOIN usuarios u ON e.registrado_por = u.id 
                ORDER BY e.created_at DESC");
        }
        jsonResponse($stmt->fetchAll());
        break;

    case 'POST':
        $data = getInput();
        $required = ['viaje_id', 'destinatario', 'destino'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                jsonResponse(['error' => "Campo '$field' requerido"], 400);
            }
        }
        $persona_id = $data['persona_id'] ?? null;
        $stmt = $db->prepare("INSERT INTO encomiendas (viaje_id, persona_id, destinatario, dni, procedencia, destino, peso, descripcion, registrado_por) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $data['viaje_id'],
            $persona_id,
            $data['destinatario'],
            $data['dni'] ?? null,
            $data['procedencia'] ?? null,
            $data['destino'],
            $data['peso'] ?? null,
            $data['descripcion'] ?? null,
            $data['registrado_por'] ?? null
        ]);
        $id = $db->lastInsertId();
        $stmt = $db->prepare("SELECT e.*, per.nombres AS persona_nombres, per.dni AS persona_dni, u.nombre AS registrado_por_nombre 
            FROM encomiendas e LEFT JOIN personas per ON e.persona_id = per.id LEFT JOIN usuarios u ON e.registrado_por = u.id WHERE e.id = ?");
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
        $stmt = $db->prepare("SELECT viaje_id FROM encomiendas WHERE id = ?");
        $stmt->execute([$id]);
        $old = $stmt->fetch();
        $viaje_id = $old ? $old['viaje_id'] : null;

        $persona_id = $data['persona_id'] ?? null;
        $stmt = $db->prepare("UPDATE encomiendas SET persona_id=?, destinatario=?, dni=?, procedencia=?, destino=?, peso=?, descripcion=? WHERE id=?");
        $stmt->execute([
            $persona_id,
            $data['destinatario'],
            $data['dni'] ?? null,
            $data['procedencia'] ?? null,
            $data['destino'],
            $data['peso'] ?? null,
            $data['descripcion'] ?? null,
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
        $stmt = $db->prepare("DELETE FROM encomiendas WHERE id = ?");
        $stmt->execute([$id]);
        jsonResponse(['mensaje' => 'Eliminado correctamente']);
        break;

    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

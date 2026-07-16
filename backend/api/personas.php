<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        $dni = $_GET['dni'] ?? null;
        if ($dni) {
            $stmt = $db->prepare("SELECT * FROM personas WHERE dni = ? LIMIT 1");
            $stmt->execute([$dni]);
            $result = $stmt->fetch();
            if (!$result) {
                $stmt = $db->prepare("SELECT p.*, per.id AS per_id, per.nombres AS per_nombres, per.dni AS per_dni, per.edad AS per_edad, per.apoderado_nombre AS per_apo_nombre, per.apoderado_documento AS per_apo_doc, per.licencia AS per_licencia, per.clase AS per_clase
                    FROM pasajeros p
                    LEFT JOIN personas per ON p.persona_id = per.id
                    WHERE p.dni = ? OR per.dni = ?
                    ORDER BY p.created_at DESC LIMIT 1");
                $stmt->execute([$dni, $dni]);
                $pas = $stmt->fetch();
                if ($pas) {
                    if ($pas['persona_id'] && $pas['per_nombres']) {
                        $result = [
                            'id' => $pas['persona_id'],
                            'nombres' => $pas['per_nombres'],
                            'dni' => $pas['per_dni'],
                            'edad' => $pas['per_edad'],
                            'apoderado_nombre' => $pas['per_apo_nombre'],
                            'apoderado_documento' => $pas['per_apo_doc'],
                            'licencia' => $pas['per_licencia'],
                            'clase' => $pas['per_clase']
                        ];
                    } else {
                        $stmt = $db->prepare("INSERT INTO personas (nombres, dni, edad, apoderado_nombre, apoderado_documento) VALUES (?, ?, ?, ?, ?)");
                        $stmt->execute([$pas['nombres'], $pas['dni'], $pas['edad'], $pas['apoderado_nombre'], $pas['apoderado_documento']]);
                        $newId = $db->lastInsertId();
                        $db->prepare("UPDATE pasajeros SET persona_id = ? WHERE id = ?")->execute([$newId, $pas['id']]);
                        $stmt = $db->prepare("SELECT * FROM personas WHERE id = ?");
                        $stmt->execute([$newId]);
                        $result = $stmt->fetch();
                    }
                }
            }
            jsonResponse($result ?: null);
            break;
        }
        $q = $_GET['q'] ?? '';
        if ($q) {
            $stmt = $db->prepare("SELECT * FROM personas WHERE nombres LIKE ? OR dni LIKE ? ORDER BY nombres ASC LIMIT 20");
            $like = "%$q%";
            $stmt->execute([$like, $like]);
            jsonResponse($stmt->fetchAll());
            break;
        }
        $stmt = $db->query("SELECT * FROM personas ORDER BY nombres ASC");
        jsonResponse($stmt->fetchAll());
        break;

    case 'POST':
        $data = getInput();
        if (empty($data['nombres'])) {
            jsonResponse(['error' => 'El campo nombres es requerido'], 400);
        }
        $stmt = $db->prepare("INSERT INTO personas (nombres, dni, edad, apoderado_nombre, apoderado_documento, licencia, clase) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $data['nombres'],
            $data['dni'] ?? null,
            isset($data['edad']) ? intval($data['edad']) : null,
            $data['apoderado_nombre'] ?? null,
            $data['apoderado_documento'] ?? null,
            $data['licencia'] ?? null,
            $data['clase'] ?? null
        ]);
        $id = $db->lastInsertId();
        $stmt = $db->prepare("SELECT * FROM personas WHERE id = ?");
        $stmt->execute([$id]);
        jsonResponse($stmt->fetch(), 201);
        break;

    case 'PUT':
        $data = getInput();
        $id = $_GET['id'] ?? $data['id'] ?? null;
        if (!$id) jsonResponse(['error' => 'ID requerido'], 400);
        $fields = [];
        $values = [];
        foreach (['nombres', 'dni', 'edad', 'apoderado_nombre', 'apoderado_documento', 'licencia', 'clase'] as $f) {
            if (array_key_exists($f, $data)) {
                $fields[] = "$f=?";
                $values[] = $f === 'edad' && $data[$f] !== null ? intval($data[$f]) : $data[$f];
            }
        }
        if (empty($fields)) jsonResponse(['error' => 'Sin datos para actualizar'], 400);
        $values[] = $id;
        $stmt = $db->prepare("UPDATE personas SET " . implode(',', $fields) . " WHERE id=?");
        $stmt->execute($values);
        jsonResponse(['mensaje' => 'Actualizado correctamente']);
        break;

    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

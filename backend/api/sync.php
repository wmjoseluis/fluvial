<?php
require_once __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método no permitido'], 405);
}

$db = getDB();
$data = getInput();
$acciones = $data['acciones'] ?? [];
$resultados = [];

foreach ($acciones as $accion) {
    $tabla = $accion['tabla'] ?? '';
    $tipo = $accion['accion'] ?? 'insert';
    $datos = $accion['datos'] ?? [];

    try {
        switch ($tabla) {
            case 'personas':
                if ($tipo === 'insert') {
                    $stmt = $db->prepare("INSERT INTO personas (nombres, dni, edad, apoderado_nombre, apoderado_documento, licencia, clase) VALUES (?,?,?,?,?,?,?)");
                    $stmt->execute([$datos['nombres'], $datos['dni'] ?? null, $datos['edad'] ?? null, $datos['apoderado_nombre'] ?? null, $datos['apoderado_documento'] ?? null, $datos['licencia'] ?? null, $datos['clase'] ?? null]);
                    $resultados[] = ['tabla' => $tabla, 'accion' => $tipo, 'exito' => true, 'id' => $db->lastInsertId(), 'local_id' => $accion['local_id'] ?? null];
                }
                break;
            case 'pasajeros':
                if ($tipo === 'insert') {
                    $stmt = $db->prepare("INSERT INTO pasajeros (viaje_id, persona_id, nombres, dni, edad, apoderado_nombre, apoderado_documento, ocupacion, peso, precio, forma_pago, procedencia, destino, punto_embarque, asiento_numero, registrado_por) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
                    $stmt->execute([$datos['viaje_id'], $datos['persona_id'] ?? null, $datos['nombres'] ?? null, $datos['dni'] ?? null, $datos['edad'] ?? null, $datos['apoderado_nombre'] ?? null, $datos['apoderado_documento'] ?? null, $datos['ocupacion'] ?? null, $datos['peso'] ?? null, $datos['precio'] ?? null, $datos['forma_pago'] ?? 'pendiente', $datos['procedencia'] ?? null, $datos['destino'], $datos['punto_embarque'] ?? null, $datos['asiento_numero'] ?? null, $datos['registrado_por'] ?? null]);
                    $resultados[] = ['tabla' => $tabla, 'accion' => $tipo, 'exito' => true, 'id' => $db->lastInsertId(), 'local_id' => $accion['local_id'] ?? null];
                }
                break;
            case 'encomiendas':
                if ($tipo === 'insert') {
                    $stmt = $db->prepare("INSERT INTO encomiendas (viaje_id, persona_id, destinatario, dni, procedencia, destino, peso, descripcion, registrado_por) VALUES (?,?,?,?,?,?,?,?,?)");
                    $stmt->execute([$datos['viaje_id'], $datos['persona_id'] ?? null, $datos['destinatario'], $datos['dni'] ?? null, $datos['procedencia'] ?? null, $datos['destino'], $datos['peso'] ?? null, $datos['descripcion'] ?? null, $datos['registrado_por'] ?? null]);
                    $resultados[] = ['tabla' => $tabla, 'accion' => $tipo, 'exito' => true, 'id' => $db->lastInsertId(), 'local_id' => $accion['local_id'] ?? null];
                }
                break;
        }
    } catch (Exception $e) {
        $resultados[] = ['tabla' => $tabla, 'accion' => $tipo, 'exito' => false, 'error' => $e->getMessage(), 'local_id' => $accion['local_id'] ?? null];
    }
}

jsonResponse(['resultados' => $resultados]);

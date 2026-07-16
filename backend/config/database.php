<?php
if (php_sapi_name() !== 'cli') {
    header('Content-Type: application/json');
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
}

if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

define('DB_HOST', 'localhost');
define('DB_NAME', 'fluvial');
define('DB_USER', 'root');
define('DB_PASS', '');

function getDB() {
    static $pdo = null;
    if ($pdo === null) {
        try {
            $pdo = new PDO(
                "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=utf8mb4",
                DB_USER,
                DB_PASS,
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES => false
                ]
            );
            ensureDatabaseSchema($pdo);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Error de conexión: ' . $e->getMessage()]);
            exit;
        }
    }
    return $pdo;
}

function columnExists($pdo, $table, $column) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
    $stmt->execute([$table, $column]);
    return intval($stmt->fetchColumn()) > 0;
}

function indexExists($pdo, $table, $index) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?");
    $stmt->execute([$table, $index]);
    return intval($stmt->fetchColumn()) > 0;
}

function tableExists($pdo, $table) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?");
    $stmt->execute([$table]);
    return intval($stmt->fetchColumn()) > 0;
}

function enumColumnHasValue($pdo, $table, $column, $value) {
    $stmt = $pdo->prepare("SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
    $stmt->execute([$table, $column]);
    $type = $stmt->fetchColumn();
    return $type && strpos($type, "'" . $value . "'") !== false;
}

function ensureDatabaseSchema($pdo) {
    if (tableExists($pdo, 'usuarios') && !enumColumnHasValue($pdo, 'usuarios', 'rol', 'llenador')) {
        $pdo->exec("ALTER TABLE usuarios MODIFY rol ENUM('secretaria','cobrador','llenador','motorista','administrador') NOT NULL");
    }
    if (tableExists($pdo, 'usuarios') && enumColumnHasValue($pdo, 'usuarios', 'rol', 'llenador')) {
        $pdo->exec("UPDATE usuarios SET rol = 'llenador' WHERE rol = 'cobrador'");
    }
    if (!tableExists($pdo, 'ruta_paradas')) {
        $pdo->exec("CREATE TABLE ruta_paradas (
            id INT AUTO_INCREMENT PRIMARY KEY,
            ruta_id INT NOT NULL,
            nombre VARCHAR(100) NOT NULL,
            orden INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (ruta_id) REFERENCES rutas(id) ON DELETE CASCADE,
            UNIQUE KEY uniq_ruta_parada_orden (ruta_id, orden)
        )");
        $stmt = $pdo->query("SELECT id, origen, destino FROM rutas");
        $insert = $pdo->prepare("INSERT INTO ruta_paradas (ruta_id, nombre, orden) VALUES (?, ?, ?)");
        foreach ($stmt->fetchAll() as $ruta) {
            $insert->execute([$ruta['id'], $ruta['origen'], 1]);
            if ($ruta['destino'] !== $ruta['origen']) {
                $insert->execute([$ruta['id'], $ruta['destino'], 2]);
            }
        }
    }
    if (!tableExists($pdo, 'ruta_tarifas')) {
        $pdo->exec("CREATE TABLE ruta_tarifas (
            id INT AUTO_INCREMENT PRIMARY KEY,
            ruta_id INT NOT NULL,
            origen VARCHAR(100) NOT NULL,
            destino VARCHAR(100) NOT NULL,
            precio DECIMAL(10,2) NOT NULL,
            activo TINYINT(1) DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (ruta_id) REFERENCES rutas(id) ON DELETE CASCADE,
            UNIQUE KEY uniq_ruta_tramo (ruta_id, origen, destino)
        )");
    }
    if (!columnExists($pdo, 'viajes', 'sentido')) {
        $pdo->exec("ALTER TABLE viajes ADD COLUMN sentido ENUM('ida','retorno') DEFAULT 'ida' AFTER ruta_id");
    }
    if (!columnExists($pdo, 'embarcaciones', 'capacidad_asientos')) {
        $pdo->exec("ALTER TABLE embarcaciones ADD COLUMN capacidad_asientos INT DEFAULT NULL AFTER capacidad_peso");
    }
    if (!columnExists($pdo, 'pasajeros', 'asiento_numero')) {
        $pdo->exec("ALTER TABLE pasajeros ADD COLUMN asiento_numero INT DEFAULT NULL AFTER destino");
    }
    if (!columnExists($pdo, 'pasajeros', 'forma_pago')) {
        $pdo->exec("ALTER TABLE pasajeros ADD COLUMN forma_pago ENUM('efectivo','yape','tarjeta','transferencia','pendiente') DEFAULT 'pendiente' AFTER precio");
    }
    if (!columnExists($pdo, 'pasajeros', 'estado_embarque')) {
        $pdo->exec("ALTER TABLE pasajeros ADD COLUMN estado_embarque ENUM('pendiente','embarcado','no_presento','bajado') DEFAULT 'pendiente' AFTER punto_embarque");
    }
    if (!columnExists($pdo, 'pasajeros', 'punto_embarque_real')) {
        $pdo->exec("ALTER TABLE pasajeros ADD COLUMN punto_embarque_real VARCHAR(100) DEFAULT NULL AFTER estado_embarque");
    }
    if (!columnExists($pdo, 'pasajeros', 'hora_embarque')) {
        $pdo->exec("ALTER TABLE pasajeros ADD COLUMN hora_embarque DATETIME DEFAULT NULL AFTER punto_embarque_real");
    }
    if (!columnExists($pdo, 'pasajeros', 'hora_bajada')) {
        $pdo->exec("ALTER TABLE pasajeros ADD COLUMN hora_bajada DATETIME DEFAULT NULL AFTER hora_embarque");
    }
    if (!indexExists($pdo, 'pasajeros', 'uniq_pasajero_asiento')) {
        $pdo->exec("ALTER TABLE pasajeros ADD UNIQUE KEY uniq_pasajero_asiento (viaje_id, asiento_numero)");
    }
}
function jsonResponse($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data);
    exit;
}

function getInput() {
    return json_decode(file_get_contents('php://input'), true);
}

function verificarCapacidadEmbarcacion($db, $viaje_id) {
    $stmt = $db->prepare("SELECT e.capacidad_peso FROM viajes v JOIN embarcaciones e ON v.embarcacion_id = e.id WHERE v.id = ?");
    $stmt->execute([$viaje_id]);
    $viaje = $stmt->fetch();
    if (!$viaje || !$viaje['capacidad_peso']) return null;

    $capacidad = floatval($viaje['capacidad_peso']);

    $stmt = $db->prepare("SELECT COALESCE(SUM(peso),0) AS total FROM pasajeros WHERE viaje_id = ?");
    $stmt->execute([$viaje_id]);
    $peso_pasajeros = floatval($stmt->fetch()['total']);

    $stmt = $db->prepare("SELECT COALESCE(SUM(peso),0) AS total FROM encomiendas WHERE viaje_id = ?");
    $stmt->execute([$viaje_id]);
    $peso_encomiendas = floatval($stmt->fetch()['total']);

    $total = $peso_pasajeros + $peso_encomiendas;

    if ($total > $capacidad) {
        $exceso = $total - $capacidad;
        return "Advertencia: El peso total cargado ($total kg) excede la capacidad de la embarcación ($capacidad kg) en $exceso kg. No es recomendable exceder el límite de peso ni de tonelaje.";
    }
    return null;
}

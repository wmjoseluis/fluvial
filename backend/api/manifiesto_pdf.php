<?php
require_once __DIR__ . '/../config/database.php';

$db = getDB();
$viaje_id = $_GET['viaje_id'] ?? null;
if (!$viaje_id) {
    http_response_code(400);
    echo 'viaje_id requerido';
    exit;
}

$stmt = $db->prepare("SELECT v.*, e.nombre AS embarcacion, e.capacidad_peso, e.tarjeta_propiedad,
    p.nombres AS motorista_nombre, p.dni AS motorista_dni, p.licencia AS motorista_licencia, p.clase AS motorista_clase,
    r.nombre AS ruta, r.origen, r.destino
    FROM viajes v
    JOIN embarcaciones e ON v.embarcacion_id = e.id
    LEFT JOIN personas p ON e.motorista_id = p.id
    JOIN rutas r ON v.ruta_id = r.id
    WHERE v.id = ?");
$stmt->execute([$viaje_id]);
$viaje = $stmt->fetch();
if (!$viaje) {
    http_response_code(404);
    echo 'Viaje no encontrado';
    exit;
}

$stmt = $db->prepare("SELECT * FROM pasajeros WHERE viaje_id = ? ORDER BY asiento_numero IS NULL, asiento_numero, created_at ASC");
$stmt->execute([$viaje_id]);
$pasajeros = $stmt->fetchAll();

$stmt = $db->prepare("SELECT e.*, per.nombres AS persona_nombres FROM encomiendas e LEFT JOIN personas per ON e.persona_id = per.id WHERE e.viaje_id = ? ORDER BY e.created_at ASC");
$stmt->execute([$viaje_id]);
$encomiendas = $stmt->fetchAll();

function pdfText($text) {
    $text = iconv('UTF-8', 'ISO-8859-1//TRANSLIT//IGNORE', (string)$text);
    return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $text);
}

function addLine(&$pages, &$page, &$y, $text, $size = 10, $bold = false) {
    if ($y < 42) {
        $pages[] = $page;
        $page = [];
        $y = 800;
    }
    $font = $bold ? 'F2' : 'F1';
    $page[] = "BT /$font $size Tf 40 $y Td (" . pdfText($text) . ") Tj ET";
    $y -= ($size + 6);
}

function formaPagoTexto($forma) {
    $map = [
        'efectivo' => 'Efectivo',
        'yape' => 'Yape',
        'tarjeta' => 'Tarjeta',
        'transferencia' => 'Transferencia',
        'pendiente' => 'Pendiente'
    ];
    return $map[$forma ?: 'pendiente'] ?? 'Pendiente';
}

$pages = [];
$page = [];
$y = 800;

$ruta = $viaje['ruta'] ?: ($viaje['origen'] . ' -> ' . $viaje['destino']);
$pesoPasajeros = 0;
foreach ($pasajeros as $p) $pesoPasajeros += floatval($p['peso'] ?? 0);
$pesoEncomiendas = 0;
foreach ($encomiendas as $e) $pesoEncomiendas += floatval($e['peso'] ?? 0);

addLine($pages, $page, $y, 'CONTROL FLUVIAL CENEPA', 16, true);
addLine($pages, $page, $y, 'MANIFIESTO DE PASAJEROS', 14, true);
addLine($pages, $page, $y, 'Viaje: ' . $ruta, 10);
addLine($pages, $page, $y, 'Fecha: ' . $viaje['fecha'] . ' ' . substr((string)$viaje['hora_salida'], 0, 5) . ' | Embarcacion: ' . ($viaje['embarcacion'] ?? ''), 10);
if (!empty($viaje['motorista_nombre'])) {
    addLine($pages, $page, $y, 'Motorista: ' . $viaje['motorista_nombre'] . ' | Lic: ' . ($viaje['motorista_licencia'] ?? '') . ' | Tjta: ' . ($viaje['tarjeta_propiedad'] ?? ''), 10);
}
addLine($pages, $page, $y, 'Pasajeros: ' . count($pasajeros) . ' | Peso pasajeros: ' . number_format($pesoPasajeros, 1) . ' kg | Encomiendas: ' . count($encomiendas) . ' | Peso encomiendas: ' . number_format($pesoEncomiendas, 1) . ' kg', 10, true);
addLine($pages, $page, $y, 'Capacidad: ' . ($viaje['capacidad_peso'] ?: '-') . ' kg', 10, true);
$y -= 8;

addLine($pages, $page, $y, 'PASAJEROS', 12, true);
addLine($pages, $page, $y, 'N  Asiento  Nombre                         DNI        Origen/Destino              Peso      Pago', 9, true);
foreach ($pasajeros as $i => $p) {
    $line = str_pad((string)($i + 1), 3)
        . str_pad((string)($p['asiento_numero'] ?: '-'), 9)
        . str_pad(substr((string)$p['nombres'], 0, 28), 31)
        . str_pad(substr((string)($p['dni'] ?: '-'), 0, 10), 11)
        . str_pad(substr((string)($p['procedencia'] ?: '-') . '/' . (string)$p['destino'], 0, 26), 28)
        . str_pad(number_format(floatval($p['peso'] ?? 0), 1) . ' kg', 10)
        . formaPagoTexto($p['forma_pago'] ?? 'pendiente');
    addLine($pages, $page, $y, $line, 8);
}

$y -= 8;
addLine($pages, $page, $y, 'ENCOMIENDAS', 12, true);
addLine($pages, $page, $y, 'N  Destinatario                  Remitente                    Origen/Destino              Peso', 9, true);
foreach ($encomiendas as $i => $e) {
    $line = str_pad((string)($i + 1), 3)
        . str_pad(substr((string)$e['destinatario'], 0, 28), 30)
        . str_pad(substr((string)($e['persona_nombres'] ?: '-'), 0, 28), 30)
        . str_pad(substr((string)($e['procedencia'] ?: '-') . '/' . (string)$e['destino'], 0, 26), 28)
        . number_format(floatval($e['peso'] ?? 0), 1) . ' kg';
    addLine($pages, $page, $y, $line, 8);
}

$y -= 18;
addLine($pages, $page, $y, '____________________        ____________________        ____________________', 10);
addLine($pages, $page, $y, 'Registrador                 Motorista                   Control', 9);
addLine($pages, $page, $y, 'Generado: ' . date('Y-m-d H:i'), 8);
$pages[] = $page;

$objects = [];
$objects[] = "<< /Type /Catalog /Pages 2 0 R >>";
$kids = [];
$pageObjects = [];
$contentObjects = [];
$nextObject = 3;
foreach ($pages as $idx => $lines) {
    $content = implode("\n", $lines);
    $contentObjects[] = "<< /Length " . strlen($content) . " >>\nstream\n$content\nendstream";
    $contentId = $nextObject++;
    $pageObjects[] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 " . ($nextObject + count($pages) * 0) . " 0 R /F2 " . ($nextObject + count($pages) * 0 + 1) . " 0 R >> >> /Contents $contentId 0 R >>";
    $kids[] = ($contentId + count($pages)) . " 0 R";
}
$fontRegularId = 3 + count($pages) * 2;
$fontBoldId = $fontRegularId + 1;

$objects = ["<< /Type /Catalog /Pages 2 0 R >>"];
$objects[] = "<< /Type /Pages /Kids [" . implode(' ', array_map(function($i) use ($pages) { return (3 + count($pages) + $i) . " 0 R"; }, array_keys($pages))) . "] /Count " . count($pages) . " >>";
foreach ($contentObjects as $obj) $objects[] = $obj;
foreach ($pages as $i => $unused) {
    $contentId = 3 + $i;
    $objects[] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 $fontRegularId 0 R /F2 $fontBoldId 0 R >> >> /Contents $contentId 0 R >>";
}
$objects[] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
$objects[] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";

$pdf = "%PDF-1.4\n";
$offsets = [0];
foreach ($objects as $i => $obj) {
    $offsets[] = strlen($pdf);
    $pdf .= ($i + 1) . " 0 obj\n$obj\nendobj\n";
}
$xref = strlen($pdf);
$pdf .= "xref\n0 " . (count($objects) + 1) . "\n";
$pdf .= "0000000000 65535 f \n";
for ($i = 1; $i <= count($objects); $i++) {
    $pdf .= str_pad((string)$offsets[$i], 10, '0', STR_PAD_LEFT) . " 00000 n \n";
}
$pdf .= "trailer\n<< /Size " . (count($objects) + 1) . " /Root 1 0 R >>\nstartxref\n$xref\n%%EOF";

$filename = 'manifiesto-viaje-' . intval($viaje_id) . '.pdf';
header('Content-Type: application/pdf');
header('Content-Disposition: inline; filename="' . $filename . '"');
header('Content-Length: ' . strlen($pdf));
echo $pdf;

CREATE DATABASE IF NOT EXISTS fluvial;
USE fluvial;

CREATE TABLE usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  usuario VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  rol ENUM('secretaria','cobrador','llenador','motorista','administrador') NOT NULL,
  activo TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE embarcaciones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  capacidad_peso DECIMAL(10,2) DEFAULT NULL,
  capacidad_asientos INT DEFAULT NULL,
  placa VARCHAR(20) DEFAULT NULL,
  motorista_id INT DEFAULT NULL,
  tarjeta_propiedad VARCHAR(100) DEFAULT NULL,
  activo TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (motorista_id) REFERENCES personas(id)
);

CREATE TABLE rutas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  origen VARCHAR(100) NOT NULL,
  destino VARCHAR(100) NOT NULL,
  activo TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE ruta_paradas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ruta_id INT NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  orden INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ruta_id) REFERENCES rutas(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_ruta_parada_orden (ruta_id, orden)
);

CREATE TABLE ruta_tarifas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ruta_id INT NOT NULL,
  origen VARCHAR(100) NOT NULL,
  destino VARCHAR(100) NOT NULL,
  precio DECIMAL(10,2) NOT NULL,
  activo TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ruta_id) REFERENCES rutas(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_ruta_tramo (ruta_id, origen, destino)
);

CREATE TABLE viajes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  embarcacion_id INT NOT NULL,
  ruta_id INT NOT NULL,
  sentido ENUM('ida','retorno') DEFAULT 'ida',
  fecha DATE NOT NULL,
  hora_salida TIME DEFAULT NULL,
  estado ENUM('programado','en_curso','finalizado','anulado') DEFAULT 'programado',
  observacion TEXT DEFAULT NULL,
  registrado_por INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (embarcacion_id) REFERENCES embarcaciones(id),
  FOREIGN KEY (ruta_id) REFERENCES rutas(id),
  FOREIGN KEY (registrado_por) REFERENCES usuarios(id)
);

CREATE TABLE personas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombres VARCHAR(150) NOT NULL,
  dni VARCHAR(20) DEFAULT NULL,
  edad INT(3) DEFAULT NULL,
  apoderado_nombre VARCHAR(255) DEFAULT NULL,
  apoderado_documento VARCHAR(50) DEFAULT NULL,
  licencia VARCHAR(50) DEFAULT NULL,
  clase VARCHAR(50) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY (dni)
);

CREATE TABLE pasajeros (
  id INT AUTO_INCREMENT PRIMARY KEY,
  viaje_id INT NOT NULL,
  persona_id INT DEFAULT NULL,
  nombres VARCHAR(150) DEFAULT NULL,
  dni VARCHAR(20) DEFAULT NULL,
  edad INT(3) DEFAULT NULL,
  apoderado_nombre VARCHAR(255) DEFAULT NULL,
  apoderado_documento VARCHAR(50) DEFAULT NULL,
  ocupacion VARCHAR(100) DEFAULT NULL,
  peso DECIMAL(5,2) DEFAULT NULL,
  precio DECIMAL(10,2) DEFAULT NULL,
  forma_pago ENUM('efectivo','yape','tarjeta','transferencia','pendiente') DEFAULT 'pendiente',
  procedencia VARCHAR(100) DEFAULT NULL,
  destino VARCHAR(100) NOT NULL,
  asiento_numero INT DEFAULT NULL,
  punto_embarque VARCHAR(100) DEFAULT NULL,
  estado_embarque ENUM('pendiente','embarcado','no_presento','bajado') DEFAULT 'pendiente',
  punto_embarque_real VARCHAR(100) DEFAULT NULL,
  hora_embarque DATETIME DEFAULT NULL,
  hora_bajada DATETIME DEFAULT NULL,
  registrado_por INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (viaje_id) REFERENCES viajes(id),
  FOREIGN KEY (persona_id) REFERENCES personas(id),
  FOREIGN KEY (registrado_por) REFERENCES usuarios(id),
  UNIQUE KEY uniq_pasajero_asiento (viaje_id, asiento_numero)
);

CREATE TABLE encomiendas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  viaje_id INT NOT NULL,
  persona_id INT DEFAULT NULL,
  destinatario VARCHAR(150) NOT NULL,
  dni VARCHAR(20) DEFAULT NULL,
  procedencia VARCHAR(100) DEFAULT NULL,
  destino VARCHAR(100) NOT NULL,
  peso DECIMAL(5,2) DEFAULT NULL,
  descripcion TEXT DEFAULT NULL,
  registrado_por INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (viaje_id) REFERENCES viajes(id),
  FOREIGN KEY (persona_id) REFERENCES personas(id),
  FOREIGN KEY (registrado_por) REFERENCES usuarios(id)
);

CREATE TABLE sync_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  dispositivo_id VARCHAR(100) DEFAULT NULL,
  tabla VARCHAR(50) NOT NULL,
  accion ENUM('insert','update','delete') NOT NULL,
  registro_id INT NOT NULL,
  datos JSON DEFAULT NULL,
  sincronizado TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE configuracion (
  id INT AUTO_INCREMENT PRIMARY KEY,
  clave VARCHAR(50) NOT NULL UNIQUE,
  valor TEXT DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO configuracion (clave, valor) VALUES
('logo_izquierdo', ''),
('logo_derecho', ''),
('titulo_reporte', '');

CREATE TABLE comunidades (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE,
  activo TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO comunidades (nombre) VALUES
('Nieva'),('Imaza'),('Huampami'),('Mamayaque'),
('Kusu'),('Uut'),('Tutumberos'),('Paantam'),
('Shaime'),('Cayambe'),('Chosica'),('San Juan'),
('Puerto Morona'),('Pagki'),('Soqui'),('Yutupis'),
('Wawaim'),('Bashunts'),('Kigkis');

INSERT INTO usuarios (nombre, usuario, password, rol) VALUES
('Admin', 'admin', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'secretaria'),
('Secretaria', 'secretaria', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'secretaria'),
('Llenador', 'llenador', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'llenador'),
('Motorista', 'motorista', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'motorista'),
('Administrador', 'administrador', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'administrador');

INSERT INTO rutas (nombre, origen, destino) VALUES
('Nieva - Imaza', 'Nieva', 'Imaza'),
('Imaza - Nieva', 'Imaza', 'Nieva'),
('Nieva - Huampami', 'Nieva', 'Huampami'),
('Huampami - Nieva', 'Huampami', 'Nieva'),
('Nieva - Mamayaque', 'Nieva', 'Mamayaque'),
('Mamayaque - Nieva', 'Mamayaque', 'Nieva'),
('Nieva - Kusu', 'Nieva', 'Kusu'),
('Kusu - Nieva', 'Kusu', 'Nieva'),
('Nieva - Tutumberos', 'Nieva', 'Tutumberos'),
('Tutumberos - Nieva', 'Tutumberos', 'Nieva'),
('Nieva - Shaime', 'Nieva', 'Shaime'),
('Shaime - Nieva', 'Shaime', 'Nieva'),
('Nieva - Cayambe', 'Nieva', 'Cayambe'),
('Cayambe - Nieva', 'Cayambe', 'Nieva'),
('Cenepa - Nieva', 'Cenepa', 'Nieva'),
('Nieva - Cenepa', 'Nieva', 'Cenepa');

INSERT INTO ruta_paradas (ruta_id, nombre, orden)
SELECT id, origen, 1 FROM rutas;

INSERT INTO ruta_paradas (ruta_id, nombre, orden)
SELECT id, destino, 2 FROM rutas WHERE destino <> origen;

INSERT INTO embarcaciones (nombre, capacidad_peso) VALUES
('Lancha 1', 5000.00),
('Lancha 2', 5000.00);

-- Para bases de datos existentes, ejecutar:
-- CREATE TABLE personas (...);
-- ALTER TABLE pasajeros ADD COLUMN persona_id INT DEFAULT NULL AFTER viaje_id, ADD FOREIGN KEY (persona_id) REFERENCES personas(id);
-- ALTER TABLE pasajeros ADD COLUMN precio DECIMAL(10,2) DEFAULT NULL AFTER peso;
-- ALTER TABLE pasajeros ADD COLUMN forma_pago ENUM('efectivo','yape','tarjeta','transferencia','pendiente') DEFAULT 'pendiente' AFTER precio;
-- ALTER TABLE pasajeros ADD COLUMN ocupacion VARCHAR(100) DEFAULT NULL AFTER apoderado_documento;
-- ALTER TABLE encomiendas ADD COLUMN persona_id INT DEFAULT NULL AFTER viaje_id, ADD FOREIGN KEY (persona_id) REFERENCES personas(id);
-- ALTER TABLE personas ADD COLUMN licencia VARCHAR(50) DEFAULT NULL AFTER apoderado_documento;
-- ALTER TABLE personas ADD COLUMN clase VARCHAR(50) DEFAULT NULL AFTER licencia;
-- ALTER TABLE embarcaciones ADD COLUMN motorista_id INT DEFAULT NULL AFTER placa, ADD FOREIGN KEY (motorista_id) REFERENCES personas(id);
-- ALTER TABLE embarcaciones ADD COLUMN tarjeta_propiedad VARCHAR(100) DEFAULT NULL AFTER motorista_id;
-- CREATE TABLE configuracion (...);

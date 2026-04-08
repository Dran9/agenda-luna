const { Router } = require('express');
const { pool } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const multer = require('multer');
const { saveFile, getFile } = require('../services/storage');
const { sendServerError } = require('../utils/httpErrors');

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const DEFAULT_HOURS = {
  lunes: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
  martes: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
  miercoles: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
  jueves: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
  viernes: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
};
const DEFAULT_DAYS = ['lunes','martes','miercoles','jueves','viernes'];

// ─── PUBLIC ────────────────────────────────────────────────────────────────

// GET /api/therapists/public — lista terapeutas activos para la pantalla de selección
router.get('/public', async (req, res) => {
  try {
    const tenantId = req.tenantId || 1;
    const [rows] = await pool.query(
      `SELECT id, first_name, last_name, specialty, bio, photo_file_key, sort_order
       FROM therapists
       WHERE tenant_id = ? AND is_active = 1
       ORDER BY sort_order ASC, first_name ASC`,
      [tenantId]
    );

    const therapists = rows.map(t => ({
      ...t,
      photo_url: t.photo_file_key ? `/api/therapists/${t.id}/photo` : null,
    }));

    res.json({ therapists });
  } catch (err) {
    sendServerError(res, req, err, { message: 'Error al cargar terapeutas', logLabel: 'therapists public' });
  }
});

// GET /api/therapists/:id/photo — foto pública del terapeuta
router.get('/:id/photo', async (req, res) => {
  try {
    const tenantId = req.tenantId || 1;
    const [rows] = await pool.query(
      'SELECT photo_file_key FROM therapists WHERE id = ? AND tenant_id = ?',
      [req.params.id, tenantId]
    );
    if (!rows[0]?.photo_file_key) return res.status(404).json({ error: 'Foto no encontrada' });

    const file = await getFile(rows[0].photo_file_key, tenantId);
    if (!file) return res.status(404).json({ error: 'Archivo no encontrado' });

    res.set('Content-Type', file.mime_type);
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(file.data);
  } catch (err) {
    sendServerError(res, req, err, { message: 'Error al cargar foto', logLabel: 'therapist photo' });
  }
});

// GET /api/therapists/:id/config — config pública del terapeuta (para calendario)
router.get('/:id/config', async (req, res) => {
  try {
    const tenantId = req.tenantId || 1;
    const [rows] = await pool.query(
      `SELECT available_days, available_hours, window_days, appointment_duration,
              buffer_hours, break_start, break_end
       FROM therapists WHERE id = ? AND tenant_id = ? AND is_active = 1`,
      [req.params.id, tenantId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Terapeuta no encontrado' });

    const t = rows[0];
    res.json({
      available_days: t.available_days || DEFAULT_DAYS,
      available_hours: t.available_hours || DEFAULT_HOURS,
      window_days: t.window_days ?? 10,
      appointment_duration: t.appointment_duration ?? 60,
      buffer_hours: t.buffer_hours ?? 3,
      break_start: t.break_start ?? '13:00',
      break_end: t.break_end ?? '14:00',
    });
  } catch (err) {
    sendServerError(res, req, err, { message: 'Error al cargar config del terapeuta', logLabel: 'therapist config' });
  }
});

// ─── ADMIN ─────────────────────────────────────────────────────────────────

// GET /api/admin/therapists — lista completa (admin)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, first_name, last_name, specialty, bio, photo_file_key,
              gcal_calendar_id, available_days, available_hours,
              appointment_duration, buffer_hours, break_start, break_end, window_days,
              default_fee, capital_fee, special_fee, is_active, sort_order,
              created_at, updated_at
       FROM therapists WHERE tenant_id = ?
       ORDER BY sort_order ASC, first_name ASC`,
      [req.tenantId]
    );

    const therapists = rows.map(t => ({
      ...t,
      photo_url: t.photo_file_key ? `/api/therapists/${t.id}/photo` : null,
    }));

    res.json({ therapists });
  } catch (err) {
    sendServerError(res, req, err, { message: 'Error al cargar terapeutas', logLabel: 'admin therapists list' });
  }
});

// POST /api/admin/therapists — crear terapeuta
router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      first_name, last_name, specialty, bio,
      gcal_calendar_id,
      available_days, available_hours,
      appointment_duration, buffer_hours,
      break_start, break_end, window_days,
      default_fee, capital_fee, special_fee,
      is_active, sort_order,
    } = req.body;

    if (!first_name || !last_name) {
      return res.status(400).json({ error: 'Nombre y apellido son requeridos' });
    }
    if (!gcal_calendar_id) {
      return res.status(400).json({ error: 'El ID de Google Calendar es requerido' });
    }

    const [result] = await pool.query(
      `INSERT INTO therapists
         (tenant_id, first_name, last_name, specialty, bio, gcal_calendar_id,
          available_days, available_hours, appointment_duration, buffer_hours,
          break_start, break_end, window_days, default_fee, capital_fee, special_fee,
          is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.tenantId,
        first_name, last_name,
        specialty || null, bio || null,
        gcal_calendar_id,
        available_days ? JSON.stringify(available_days) : JSON.stringify(DEFAULT_DAYS),
        available_hours ? JSON.stringify(available_hours) : JSON.stringify(DEFAULT_HOURS),
        appointment_duration ?? 60,
        buffer_hours ?? 3,
        break_start ?? '13:00',
        break_end ?? '14:00',
        window_days ?? 10,
        default_fee ?? 250,
        capital_fee ?? 300,
        special_fee ?? 150,
        is_active !== undefined ? is_active : true,
        sort_order ?? 0,
      ]
    );

    const [rows] = await pool.query('SELECT * FROM therapists WHERE id = ?', [result.insertId]);
    res.status(201).json({ therapist: rows[0] });
  } catch (err) {
    sendServerError(res, req, err, { message: 'Error al crear terapeuta', logLabel: 'admin therapists create' });
  }
});

// PUT /api/admin/therapists/:id — editar terapeuta
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const allowed = [
      'first_name', 'last_name', 'specialty', 'bio',
      'gcal_calendar_id',
      'available_days', 'available_hours',
      'appointment_duration', 'buffer_hours',
      'break_start', 'break_end', 'window_days',
      'default_fee', 'capital_fee', 'special_fee',
      'is_active', 'sort_order',
    ];

    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = typeof req.body[key] === 'object' ? JSON.stringify(req.body[key]) : req.body[key];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No hay campos para actualizar' });
    }

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), req.params.id, req.tenantId];

    await pool.query(
      `UPDATE therapists SET ${setClauses} WHERE id = ? AND tenant_id = ?`,
      values
    );

    const [rows] = await pool.query('SELECT * FROM therapists WHERE id = ? AND tenant_id = ?', [req.params.id, req.tenantId]);
    if (!rows[0]) return res.status(404).json({ error: 'Terapeuta no encontrado' });

    res.json({ therapist: rows[0] });
  } catch (err) {
    sendServerError(res, req, err, { message: 'Error al actualizar terapeuta', logLabel: 'admin therapists update' });
  }
});

// DELETE /api/admin/therapists/:id — desactivar (soft: is_active = false)
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const [result] = await pool.query(
      'UPDATE therapists SET is_active = FALSE WHERE id = ? AND tenant_id = ?',
      [req.params.id, req.tenantId]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Terapeuta no encontrado' });
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, req, err, { message: 'Error al desactivar terapeuta', logLabel: 'admin therapists delete' });
  }
});

// POST /api/admin/therapists/:id/photo — subir foto
router.post('/:id/photo', authMiddleware, upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No se recibió imagen' });

    const [rows] = await pool.query(
      'SELECT id FROM therapists WHERE id = ? AND tenant_id = ?',
      [req.params.id, req.tenantId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Terapeuta no encontrado' });

    const fileKey = `therapist_photo_${req.params.id}`;
    await saveFile(fileKey, req.file.buffer, req.file.mimetype, req.file.originalname, req.tenantId);

    await pool.query(
      'UPDATE therapists SET photo_file_key = ? WHERE id = ? AND tenant_id = ?',
      [fileKey, req.params.id, req.tenantId]
    );

    res.json({ ok: true, photo_url: `/api/therapists/${req.params.id}/photo` });
  } catch (err) {
    sendServerError(res, req, err, { message: 'Error al subir foto', logLabel: 'admin therapists photo' });
  }
});

module.exports = router;

import { useState, useEffect, useRef } from 'react';
import { Plus, Pencil, Trash2, ChevronDown, ChevronUp, Upload, ToggleLeft, ToggleRight, GripVertical } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { api } from '../../utils/api';
import { useToast, Toast } from '../../hooks/useToast';

const DAY_LABELS = {
  lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles',
  jueves: 'Jueves', viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo',
};
const ALL_DAYS = ['lunes','martes','miercoles','jueves','viernes','sabado','domingo'];

const DEFAULT_HOURS = {
  lunes: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
  martes: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
  miercoles: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
  jueves: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
  viernes: ['09:00','10:00','11:00','12:00','15:00','16:00','17:00','18:00'],
};

const EMPTY_FORM = {
  first_name: '', last_name: '', specialty: '', bio: '',
  gcal_calendar_id: '',
  available_days: ['lunes','martes','miercoles','jueves','viernes'],
  available_hours: DEFAULT_HOURS,
  appointment_duration: 60,
  buffer_hours: 3,
  break_start: '13:00',
  break_end: '14:00',
  window_days: 10,
  default_fee: 250,
  capital_fee: 300,
  special_fee: 150,
  is_active: true,
  sort_order: 0,
};

function parseHours(raw) {
  try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return DEFAULT_HOURS; }
}
function parseDays(raw) {
  try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return Object.keys(DEFAULT_HOURS); }
}

export default function Therapists() {
  const [therapists, setTherapists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [expandedId, setExpandedId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [pendingPhotoFile, setPendingPhotoFile] = useState(null);
  const [pendingPhotoPreview, setPendingPhotoPreview] = useState(null);
  const { toast, show: showToast } = useToast();
  const photoInputRef = useRef();

  useEffect(() => { loadTherapists(); }, []);

  async function loadTherapists() {
    setLoading(true);
    try {
      const data = await api.get('/admin/therapists');
      setTherapists(data.therapists || []);
    } catch {
      showToast('Error al cargar terapeutas', 'error');
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setEditId(null);
    setForm(EMPTY_FORM);
    setPendingPhotoFile(null);
    setPendingPhotoPreview(null);
    setShowForm(true);
  }

  function openEdit(t) {
    setEditId(t.id);
    setForm({
      first_name: t.first_name || '',
      last_name: t.last_name || '',
      specialty: t.specialty || '',
      bio: t.bio || '',
      gcal_calendar_id: t.gcal_calendar_id || '',
      available_days: parseDays(t.available_days),
      available_hours: parseHours(t.available_hours),
      appointment_duration: t.appointment_duration ?? 60,
      buffer_hours: t.buffer_hours ?? 3,
      break_start: t.break_start || '13:00',
      break_end: t.break_end || '14:00',
      window_days: t.window_days ?? 10,
      default_fee: t.default_fee ?? 250,
      capital_fee: t.capital_fee ?? 300,
      special_fee: t.special_fee ?? 150,
      is_active: t.is_active !== false,
      sort_order: t.sort_order ?? 0,
    });
    setPendingPhotoFile(null);
    setPendingPhotoPreview(t.photo_url || null);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditId(null);
    setPendingPhotoFile(null);
    setPendingPhotoPreview(null);
  }

  function handlePhotoChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    setPendingPhotoFile(file);
    setPendingPhotoPreview(URL.createObjectURL(file));
  }

  function toggleDay(day) {
    setForm(prev => {
      const days = prev.available_days.includes(day)
        ? prev.available_days.filter(d => d !== day)
        : [...prev.available_days, day];
      return { ...prev, available_days: days };
    });
  }

  function setHoursForDay(day, value) {
    // value = string like "09:00,10:00,11:00"
    const hours = value.split(',').map(h => h.trim()).filter(h => /^\d{2}:\d{2}$/.test(h));
    setForm(prev => ({
      ...prev,
      available_hours: { ...prev.available_hours, [day]: hours },
    }));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.first_name.trim() || !form.last_name.trim()) {
      showToast('Nombre y apellido son obligatorios', 'error'); return;
    }
    if (!form.gcal_calendar_id.trim()) {
      showToast('El ID de Google Calendar es obligatorio', 'error'); return;
    }
    setSaving(true);
    try {
      let result;
      if (editId) {
        result = await api.put(`/admin/therapists/${editId}`, form);
      } else {
        result = await api.post('/admin/therapists', form);
      }
      const savedId = result.therapist?.id || editId;

      // Upload photo if pending
      if (pendingPhotoFile && savedId) {
        setPhotoUploading(true);
        try {
          const formData = new FormData();
          formData.append('photo', pendingPhotoFile);
          await api.upload(`/admin/therapists/${savedId}/photo`, formData);
        } catch {
          showToast('Terapeuta guardado, pero hubo un error al subir la foto', 'warning');
        } finally {
          setPhotoUploading(false);
        }
      }

      showToast(editId ? 'Terapeuta actualizado' : 'Terapeuta creado', 'success');
      closeForm();
      loadTherapists();
    } catch (err) {
      showToast(err.message || 'Error al guardar', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(t) {
    try {
      await api.put(`/admin/therapists/${t.id}`, { is_active: !t.is_active });
      showToast(t.is_active ? 'Terapeuta desactivado' : 'Terapeuta activado', 'success');
      loadTherapists();
    } catch {
      showToast('Error al cambiar estado', 'error');
    }
  }

  async function handleDelete(t) {
    if (!window.confirm(`¿Desactivar a ${t.first_name} ${t.last_name}? Podrás reactivarlo después.`)) return;
    try {
      await api.delete(`/admin/therapists/${t.id}`);
      showToast('Terapeuta desactivado', 'success');
      loadTherapists();
    } catch {
      showToast('Error al desactivar', 'error');
    }
  }

  return (
    <AdminLayout title="Terapeutas">
      <Toast toast={toast} />

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: '#1e293b' }}>Terapeutas</h2>
          <p style={{ fontSize: 15, color: '#64748b', marginTop: 2 }}>
            {therapists.filter(t => t.is_active).length} activos · {therapists.length} total
          </p>
        </div>
        <button type="button" onClick={openCreate}
          className="btn-sm"
          style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#5b2d8e', color: 'white', border: 'none', borderRadius: 10, padding: '8px 16px', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
          <Plus size={16} /> Nuevo terapeuta
        </button>
      </div>

      {/* List */}
      {loading ? (
        <p style={{ color: '#64748b', textAlign: 'center', padding: '40px 0' }}>Cargando...</p>
      ) : therapists.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>👩‍⚕️</div>
          <p style={{ fontSize: 18, fontWeight: 600 }}>No hay terapeutas registrados</p>
          <p style={{ fontSize: 15, marginTop: 4 }}>Crea el primero con el botón de arriba</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {therapists.map(t => (
            <div key={t.id} style={{
              border: '1px solid #e2e8f0', borderRadius: 14, background: 'white',
              opacity: t.is_active ? 1 : 0.6,
            }}>
              {/* Row */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px' }}>
                <GripVertical size={18} color="#cbd5e1" style={{ flexShrink: 0 }} />

                {/* Photo */}
                {t.photo_url ? (
                  <img src={`${t.photo_url}?t=${Date.now()}`} alt="" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                ) : (
                  <div style={{ width: 48, height: 48, borderRadius: '50%', flexShrink: 0, background: '#f3e5f5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, color: '#5b2d8e' }}>
                    {t.first_name[0]}{t.last_name[0]}
                  </div>
                )}

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 17, fontWeight: 700, color: '#1e293b' }}>
                    {t.first_name} {t.last_name}
                    {!t.is_active && <span style={{ marginLeft: 8, fontSize: 12, color: '#94a3b8', fontWeight: 400 }}>inactivo</span>}
                  </div>
                  {t.specialty && <div style={{ fontSize: 14, color: '#5b2d8e', marginTop: 2 }}>{t.specialty}</div>}
                  <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    GCal: {t.gcal_calendar_id}
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button type="button" onClick={() => handleToggleActive(t)}
                    title={t.is_active ? 'Desactivar' : 'Activar'}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}>
                    {t.is_active
                      ? <ToggleRight size={22} color="#10b981" />
                      : <ToggleLeft size={22} color="#cbd5e1" />}
                  </button>
                  <button type="button" onClick={() => openEdit(t)}
                    style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer' }}>
                    <Pencil size={15} color="#475569" />
                  </button>
                  <button type="button" onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}
                    style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer' }}>
                    {expandedId === t.id ? <ChevronUp size={15} color="#475569" /> : <ChevronDown size={15} color="#475569" />}
                  </button>
                </div>
              </div>

              {/* Expanded detail */}
              {expandedId === t.id && (
                <div style={{ borderTop: '1px solid #f1f5f9', padding: '14px 16px', background: '#fafafa', borderRadius: '0 0 14px 14px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
                    <InfoItem label="Duración sesión" value={`${t.appointment_duration} min`} />
                    <InfoItem label="Buffer" value={`${t.buffer_hours} h`} />
                    <InfoItem label="Ventana" value={`${t.window_days} días`} />
                    <InfoItem label="Descanso" value={`${t.break_start}–${t.break_end}`} />
                    <InfoItem label="Arancel por defecto" value={`Bs ${t.default_fee}`} />
                    <InfoItem label="Arancel capital" value={`Bs ${t.capital_fee}`} />
                    <InfoItem label="Arancel especial" value={`Bs ${t.special_fee}`} />
                    <InfoItem label="Orden" value={String(t.sort_order)} />
                  </div>
                  <div style={{ marginTop: 12 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: 1 }}>Días disponibles</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                      {parseDays(t.available_days).map(d => (
                        <span key={d} style={{ background: '#f3e5f5', color: '#5b2d8e', borderRadius: 6, padding: '2px 10px', fontSize: 13, fontWeight: 600 }}>
                          {DAY_LABELS[d] || d}
                        </span>
                      ))}
                    </div>
                  </div>
                  {t.bio && (
                    <div style={{ marginTop: 12, fontSize: 14, color: '#475569', fontStyle: 'italic' }}>"{t.bio}"</div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── FORM MODAL ── */}
      {showForm && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 200,
          display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
          overflowY: 'auto', padding: '20px 16px',
        }}
          onClick={e => { if (e.target === e.currentTarget) closeForm(); }}
        >
          <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 560, padding: 24, boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
            <h3 style={{ fontSize: 20, fontWeight: 700, color: '#1e293b', marginBottom: 20 }}>
              {editId ? 'Editar terapeuta' : 'Nuevo terapeuta'}
            </h3>

            <form onSubmit={handleSave}>
              {/* Photo upload */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
                <div style={{ position: 'relative' }}>
                  {pendingPhotoPreview ? (
                    <img src={pendingPhotoPreview} alt="" style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: 72, height: 72, borderRadius: '50%', background: '#f3e5f5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700, color: '#5b2d8e' }}>
                      {form.first_name ? form.first_name[0] : '?'}
                    </div>
                  )}
                </div>
                <div>
                  <button type="button" onClick={() => photoInputRef.current?.click()}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '7px 12px', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                    <Upload size={14} /> {pendingPhotoPreview ? 'Cambiar foto' : 'Subir foto'}
                  </button>
                  <input ref={photoInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePhotoChange} />
                  <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>JPG o PNG, máx 5MB</p>
                </div>
              </div>

              {/* Name */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                <label>
                  <FieldLabel text="Nombre *" />
                  <input className="input-field" style={{ height: 44 }} value={form.first_name}
                    onChange={e => setForm(p => ({ ...p, first_name: e.target.value }))} placeholder="Cecilia" required />
                </label>
                <label>
                  <FieldLabel text="Apellido *" />
                  <input className="input-field" style={{ height: 44 }} value={form.last_name}
                    onChange={e => setForm(p => ({ ...p, last_name: e.target.value }))} placeholder="Mendoza" required />
                </label>
              </div>

              <label style={{ display: 'block', marginBottom: 14 }}>
                <FieldLabel text="Especialidad" />
                <input className="input-field" style={{ height: 44 }} value={form.specialty}
                  onChange={e => setForm(p => ({ ...p, specialty: e.target.value }))} placeholder="Terapia holística, Constelaciones..." />
              </label>

              <label style={{ display: 'block', marginBottom: 14 }}>
                <FieldLabel text="Bio corta (visible al público)" />
                <textarea className="input-field" style={{ height: 72, resize: 'none' }} value={form.bio}
                  onChange={e => setForm(p => ({ ...p, bio: e.target.value }))} placeholder="Descripción breve que verán los clientes..." />
              </label>

              <label style={{ display: 'block', marginBottom: 20 }}>
                <FieldLabel text="Google Calendar ID *" />
                <input className="input-field" style={{ height: 44, fontFamily: 'monospace', fontSize: 13 }} value={form.gcal_calendar_id}
                  onChange={e => setForm(p => ({ ...p, gcal_calendar_id: e.target.value }))}
                  placeholder="xxxxxxxx@group.calendar.google.com" required />
                <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                  El ID del calendario compartido en Google Calendar
                </p>
              </label>

              <hr style={{ border: 'none', borderTop: '1px solid #f1f5f9', marginBottom: 18 }} />

              {/* Availability */}
              <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b', marginBottom: 12 }}>Disponibilidad</div>

              <div style={{ marginBottom: 14 }}>
                <FieldLabel text="Días disponibles" />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                  {ALL_DAYS.map(day => (
                    <button key={day} type="button" onClick={() => toggleDay(day)}
                      style={{
                        padding: '5px 12px', borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                        border: form.available_days.includes(day) ? '2px solid #5b2d8e' : '2px solid #e2e8f0',
                        background: form.available_days.includes(day) ? '#fdf4fc' : 'white',
                        color: form.available_days.includes(day) ? '#5b2d8e' : '#475569',
                      }}>
                      {DAY_LABELS[day]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hours per active day */}
              {form.available_days.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <FieldLabel text="Horarios disponibles (separados por coma)" />
                  {form.available_days.map(day => (
                    <div key={day} style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#5b2d8e', width: 76, flexShrink: 0 }}>{DAY_LABELS[day]}</span>
                      <input
                        className="input-field"
                        style={{ height: 36, fontSize: 13, flex: 1 }}
                        value={(form.available_hours[day] || []).join(', ')}
                        onChange={e => setHoursForDay(day, e.target.value)}
                        placeholder="09:00, 10:00, 11:00..."
                      />
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                <label>
                  <FieldLabel text="Duración sesión (min)" />
                  <input className="input-field" style={{ height: 44 }} type="number" min={15} max={180}
                    value={form.appointment_duration}
                    onChange={e => setForm(p => ({ ...p, appointment_duration: parseInt(e.target.value) || 60 }))} />
                </label>
                <label>
                  <FieldLabel text="Buffer antes (horas)" />
                  <input className="input-field" style={{ height: 44 }} type="number" min={0} max={48}
                    value={form.buffer_hours}
                    onChange={e => setForm(p => ({ ...p, buffer_hours: parseInt(e.target.value) || 3 }))} />
                </label>
                <label>
                  <FieldLabel text="Descanso desde" />
                  <input className="input-field" style={{ height: 44 }} type="time"
                    value={form.break_start}
                    onChange={e => setForm(p => ({ ...p, break_start: e.target.value }))} />
                </label>
                <label>
                  <FieldLabel text="Descanso hasta" />
                  <input className="input-field" style={{ height: 44 }} type="time"
                    value={form.break_end}
                    onChange={e => setForm(p => ({ ...p, break_end: e.target.value }))} />
                </label>
                <label>
                  <FieldLabel text="Ventana de reserva (días)" />
                  <input className="input-field" style={{ height: 44 }} type="number" min={1} max={90}
                    value={form.window_days}
                    onChange={e => setForm(p => ({ ...p, window_days: parseInt(e.target.value) || 10 }))} />
                </label>
                <label>
                  <FieldLabel text="Orden en lista" />
                  <input className="input-field" style={{ height: 44 }} type="number" min={0}
                    value={form.sort_order}
                    onChange={e => setForm(p => ({ ...p, sort_order: parseInt(e.target.value) || 0 }))} />
                </label>
              </div>

              <hr style={{ border: 'none', borderTop: '1px solid #f1f5f9', marginBottom: 18 }} />

              {/* Fees */}
              <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b', marginBottom: 12 }}>Aranceles</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 20 }}>
                <label>
                  <FieldLabel text="Por defecto (Bs)" />
                  <input className="input-field" style={{ height: 44 }} type="number" min={0}
                    value={form.default_fee}
                    onChange={e => setForm(p => ({ ...p, default_fee: parseInt(e.target.value) || 0 }))} />
                </label>
                <label>
                  <FieldLabel text="Capital (Bs)" />
                  <input className="input-field" style={{ height: 44 }} type="number" min={0}
                    value={form.capital_fee}
                    onChange={e => setForm(p => ({ ...p, capital_fee: parseInt(e.target.value) || 0 }))} />
                </label>
                <label>
                  <FieldLabel text="Especial (Bs)" />
                  <input className="input-field" style={{ height: 44 }} type="number" min={0}
                    value={form.special_fee}
                    onChange={e => setForm(p => ({ ...p, special_fee: parseInt(e.target.value) || 0 }))} />
                </label>
              </div>

              {/* Active toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
                <button type="button" onClick={() => setForm(p => ({ ...p, is_active: !p.is_active }))}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  {form.is_active
                    ? <ToggleRight size={28} color="#10b981" />
                    : <ToggleLeft size={28} color="#cbd5e1" />}
                </button>
                <span style={{ fontSize: 15, fontWeight: 600, color: form.is_active ? '#10b981' : '#94a3b8' }}>
                  {form.is_active ? 'Activo — visible en el booking' : 'Inactivo — oculto del booking'}
                </span>
              </div>

              {/* Buttons */}
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="submit" disabled={saving || photoUploading}
                  style={{ flex: 1, background: '#5b2d8e', color: 'white', border: 'none', borderRadius: 12, padding: '12px 0', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>
                  {saving || photoUploading ? 'Guardando...' : (editId ? 'Guardar cambios' : 'Crear terapeuta')}
                </button>
                <button type="button" onClick={closeForm}
                  style={{ background: '#f1f5f9', color: '#475569', border: 'none', borderRadius: 12, padding: '12px 20px', fontWeight: 600, fontSize: 16, cursor: 'pointer' }}>
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

function FieldLabel({ text }) {
  return <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>{text}</div>;
}

function InfoItem({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8 }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', marginTop: 2 }}>{value}</div>
    </div>
  );
}

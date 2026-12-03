// Validates and normalizes a request body against a resource field list.
function validateBody(fields, body, { partial = false } = {}) {
  const errors = [];
  const clean = {};
  for (const f of fields) {
    const raw = body[f.name];
    const empty = raw === undefined || raw === null || raw === '';
    if (empty) {
      if (f.required && !partial) errors.push(`${f.label || f.name} es obligatorio`);
      if (!partial) clean[f.name] = null;
      continue;
    }
    switch (f.type) {
      case 'string':
      case 'text': {
        const v = String(raw).trim();
        if (v.length > (f.max || 255)) errors.push(`${f.label || f.name} excede ${f.max || 255} caracteres`);
        clean[f.name] = v;
        break;
      }
      case 'int':
      case 'fk': {
        const n = Number(raw);
        if (!Number.isInteger(n) || n < (f.min ?? 0)) errors.push(`${f.label || f.name} debe ser un entero válido`);
        clean[f.name] = n;
        break;
      }
      case 'decimal': {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) errors.push(`${f.label || f.name} debe ser un número válido`);
        clean[f.name] = n;
        break;
      }
      case 'date': {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(raw))) errors.push(`${f.label || f.name} debe tener formato AAAA-MM-DD`);
        clean[f.name] = String(raw);
        break;
      }
      case 'enum': {
        if (!f.options.includes(raw)) errors.push(`${f.label || f.name} debe ser uno de: ${f.options.join(', ')}`);
        clean[f.name] = raw;
        break;
      }
      default:
        errors.push(`Tipo no soportado: ${f.type}`);
    }
  }
  return { errors, clean };
}

function validateCredentials({ email, password, name }, { requireName = false } = {}) {
  const errors = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) errors.push('Correo inválido');
  if (String(password || '').length < 8) errors.push('La contraseña debe tener al menos 8 caracteres');
  if (requireName && String(name || '').trim().length < 2) errors.push('Nombre obligatorio');
  return errors;
}

module.exports = { validateBody, validateCredentials };

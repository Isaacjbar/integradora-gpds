module.exports = {
  "name": "VetCita",
  "tagline": "Citas para clínica veterinaria",
  "color": "#1d4ed8",
  "resources": [
    {
      "table": "especies",
      "label": "Especies",
      "access": "catalog",
      "fields": [
        {
          "name": "name",
          "label": "Nombre",
          "type": "string",
          "required": true,
          "max": 60
        }
      ],
      "seed": [
        {
          "name": "Perro"
        },
        {
          "name": "Gato"
        },
        {
          "name": "Ave"
        }
      ]
    },
    {
      "table": "servicios",
      "label": "Servicios",
      "access": "catalog",
      "fields": [
        {
          "name": "name",
          "label": "Servicio",
          "type": "string",
          "required": true,
          "max": 100
        },
        {
          "name": "price",
          "label": "Precio",
          "type": "decimal",
          "required": true
        }
      ],
      "seed": [
        {
          "name": "Consulta general",
          "price": 350
        },
        {
          "name": "Vacunación",
          "price": 250
        }
      ]
    },
    {
      "table": "citas",
      "label": "Mis citas",
      "access": "owned",
      "fields": [
        {
          "name": "mascota",
          "label": "Mascota",
          "type": "string",
          "required": true,
          "max": 80
        },
        {
          "name": "especie_id",
          "label": "Especie",
          "type": "fk",
          "ref": "especies",
          "required": true
        },
        {
          "name": "servicio_id",
          "label": "Servicio",
          "type": "fk",
          "ref": "servicios",
          "required": true
        },
        {
          "name": "fecha",
          "label": "Fecha",
          "type": "date",
          "required": true
        },
        {
          "name": "notas",
          "label": "Notas",
          "type": "text",
          "max": 500
        }
      ]
    }
  ]
};

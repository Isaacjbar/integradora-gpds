module.exports = {
  "name": "TallerPro",
  "tagline": "Órdenes de servicio mecánico",
  "color": "#b45309",
  "resources": [
    {
      "table": "marcas",
      "label": "Marcas",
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
          "name": "Nissan"
        },
        {
          "name": "Volkswagen"
        },
        {
          "name": "Toyota"
        }
      ]
    },
    {
      "table": "refacciones",
      "label": "Refacciones",
      "access": "catalog",
      "fields": [
        {
          "name": "name",
          "label": "Refacción",
          "type": "string",
          "required": true,
          "max": 120
        },
        {
          "name": "marca_id",
          "label": "Marca",
          "type": "fk",
          "ref": "marcas",
          "required": true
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
          "name": "Balatas delanteras",
          "marca_id": 1,
          "price": 780
        },
        {
          "name": "Filtro de aceite",
          "marca_id": 3,
          "price": 190
        }
      ]
    },
    {
      "table": "ordenes",
      "label": "Mis órdenes",
      "access": "owned",
      "fields": [
        {
          "name": "cliente",
          "label": "Cliente",
          "type": "string",
          "required": true,
          "max": 120
        },
        {
          "name": "vehiculo",
          "label": "Vehículo",
          "type": "string",
          "required": true,
          "max": 120
        },
        {
          "name": "marca_id",
          "label": "Marca",
          "type": "fk",
          "ref": "marcas",
          "required": true
        },
        {
          "name": "descripcion",
          "label": "Descripción",
          "type": "text",
          "max": 500
        },
        {
          "name": "estado",
          "label": "Estado",
          "type": "enum",
          "options": [
            "Recibido",
            "En proceso",
            "Listo"
          ],
          "required": true
        }
      ]
    }
  ]
};

module.exports = {
  "name": "BiblioTeca",
  "tagline": "Catálogo y préstamos de libros",
  "color": "#0f766e",
  "resources": [
    {
      "table": "categorias",
      "label": "Categorías",
      "access": "catalog",
      "fields": [
        {
          "name": "name",
          "label": "Nombre",
          "type": "string",
          "required": true,
          "max": 80
        }
      ],
      "seed": [
        {
          "name": "Novela"
        },
        {
          "name": "Ciencia"
        },
        {
          "name": "Tecnología"
        }
      ]
    },
    {
      "table": "libros",
      "label": "Libros",
      "access": "catalog",
      "fields": [
        {
          "name": "title",
          "label": "Título",
          "type": "string",
          "required": true,
          "max": 150
        },
        {
          "name": "author",
          "label": "Autor",
          "type": "string",
          "required": true,
          "max": 120
        },
        {
          "name": "categoria_id",
          "label": "Categoría",
          "type": "fk",
          "ref": "categorias",
          "required": true
        },
        {
          "name": "stock",
          "label": "Existencias",
          "type": "int",
          "required": true
        }
      ],
      "seed": [
        {
          "title": "Clean Code",
          "author": "Robert C. Martin",
          "categoria_id": 3,
          "stock": 4
        },
        {
          "title": "Cosmos",
          "author": "Carl Sagan",
          "categoria_id": 2,
          "stock": 2
        }
      ]
    },
    {
      "table": "prestamos",
      "label": "Mis préstamos",
      "access": "owned",
      "fields": [
        {
          "name": "libro_id",
          "label": "Libro",
          "type": "fk",
          "ref": "libros",
          "required": true
        },
        {
          "name": "fecha_devolucion",
          "label": "Fecha de devolución",
          "type": "date",
          "required": true
        },
        {
          "name": "estado",
          "label": "Estado",
          "type": "enum",
          "options": [
            "Activo",
            "Devuelto"
          ],
          "required": true
        }
      ]
    }
  ]
};

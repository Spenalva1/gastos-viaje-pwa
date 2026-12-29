// Valores por defecto. Si la app se conecta a la planilla,
// usa las listas de la hoja "Config" en lugar de estas.
window.APP_DEFAULTS = {
  medios: [
    { nombre: 'Efectivo', tipo: 'Efectivo', titular: 'Ambos' },
    { nombre: 'Visa Santi', tipo: 'Crédito', titular: 'Santi' },
    { nombre: 'Mastercard Santi', tipo: 'Crédito', titular: 'Santi' },
    { nombre: 'Visa extensión Cata', tipo: 'Crédito', titular: 'Cata' },
    { nombre: 'Prex Argentina Santi', tipo: 'Prepaga', titular: 'Santi' },
    { nombre: 'Prex Uruguay Santi', tipo: 'Prepaga', titular: 'Santi' }
  ],
  categorias: ['Alojamiento', 'Vuelos', 'Trenes', 'Transporte local', 'Comida',
    'Actividades y entradas', 'Compras', 'Otros'],
  monedas: ['EUR', 'GBP', 'USD', 'ARS', 'UYU'],
  ciudades: ['Antes del viaje', 'Londres', 'París', 'Roma', 'Barcelona', 'Sevilla',
    'Granada', 'Madrid', 'Otra'],
  personas: ['Santi', 'Cata'],
  para: ['Ambos', 'Santi', 'Cata']
};

// Para sugerir ciudad y moneda según la fecha del gasto.
window.ITINERARIO = [
  { desde: '2027-01-16', ciudad: 'Londres', moneda: 'GBP' },
  { desde: '2027-01-21', ciudad: 'París', moneda: 'EUR' },
  { desde: '2027-01-25', ciudad: 'Roma', moneda: 'EUR' },
  { desde: '2027-01-28', ciudad: 'Barcelona', moneda: 'EUR' },
  { desde: '2027-02-01', ciudad: 'Sevilla', moneda: 'EUR' },
  { desde: '2027-02-03', ciudad: 'Granada', moneda: 'EUR' },
  { desde: '2027-02-05', ciudad: 'Madrid', moneda: 'EUR' }
];
window.FIN_VIAJE = '2027-02-08';

window.ICONOS_CATEGORIA = {
  'Alojamiento': '🏨',
  'Vuelos': '✈️',
  'Trenes': '🚆',
  'Transporte local': '🚇',
  'Comida': '🍝',
  'Actividades y entradas': '🎟️',
  'Compras': '🛍️',
  'Otros': '📦'
};

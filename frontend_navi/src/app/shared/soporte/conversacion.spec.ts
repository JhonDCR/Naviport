import { describe, expect, it } from 'vitest';
import { conversacion, estadoParaCliente, isTicket, ultimo, type Ticket } from './conversacion';

const ticket: Ticket = { _id: '1', codigo: 'TKT-1', tipo: 'supervisor', asunto: 'Llegada', mensaje: '¿Cuándo llega?', estado: 'abierto', prioridad: 'media', usuarioId: { nombre: 'Gary' } };

describe('conversación de soporte', () => {
  it('empieza con la consulta y conserva la respuesta de las anteriores al chat', () => {
    expect(conversacion(ticket).map(({ texto }) => texto)).toEqual(['¿Cuándo llega?']);
    expect(conversacion({ ...ticket, respuesta: 'El lunes' }).map(({ autor }) => autor)).toEqual(['usuario', 'equipo']);
  });

  it('con mensajes no repite la última respuesta', () => {
    const chat: Ticket = { ...ticket, respuesta: 'El lunes', mensajes: [{ autor: 'equipo', nombre: 'Elena', texto: 'El lunes' }, { autor: 'usuario', nombre: 'Gary', texto: 'Gracias' }] };
    expect(conversacion(chat)).toHaveLength(3);
    expect(ultimo(chat).texto).toBe('Gracias');
  });

  it('avisa al cliente que le respondieron aunque siga en proceso', () => {
    expect(estadoParaCliente({ ...ticket, estado: 'en_proceso' }).label).toBe('En revisión');
    expect(estadoParaCliente({ ...ticket, estado: 'en_proceso', respuesta: 'El lunes' }).label).toBe('Respondida');
  });

  it('descarta registros incompletos', () => {
    expect(isTicket(ticket)).toBe(true);
    expect(isTicket({ ...ticket, estado: 'otro' })).toBe(false);
  });
});

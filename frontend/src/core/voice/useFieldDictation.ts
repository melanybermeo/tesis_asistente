import { useEffect, useRef, useState } from 'react';
import { globalVoiceEngine } from './VoiceEngine';
import {
  detenerEscucha,
  detenerVoz,
  escuchar,
  hablar,
  pedirPermisoMicrofono,
} from '../../services/voz';
import type { ToastType } from '../../context/ToastContext';

type ShowToast = (message: string, type?: ToastType, options?: { speak?: boolean }) => void;

/** Pausa para que el TTS suelte el audio antes de abrir el micrófono. */
const PAUSA_ANTES_DE_ESCUCHAR_MS = 300;
/** Tiempo máximo de escucha por dictado. */
const TIEMPO_MAX_ESCUCHA_MS = 7000;

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Dictado por voz para campos de formulario.
 * - dictate(campo, etiqueta, onText): dice "Dicta <etiqueta>", escucha y entrega el texto reconocido.
 * - Tocar de nuevo el micrófono del campo que está escuchando cancela el dictado.
 * - activeField indica qué campo está escuchando (para pintar el botón).
 */
export function useFieldDictation(showToast: ShowToast) {
  const [activeField, setActiveField] = useState<string | null>(null);
  const intentoRef = useRef(0);
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      intentoRef.current++;
      void detenerEscucha();
    };
  }, []);

  const cancel = () => {
    intentoRef.current++;
    setActiveField(null);
    void detenerVoz();
    void detenerEscucha();
  };

  const dictate = async (field: string, label: string, onText: (text: string) => void) => {
    globalVoiceEngine.triggerHapticVibration(70);

    // Segundo toque en el mismo campo: detener
    if (activeField === field) {
      cancel();
      return;
    }

    const intento = ++intentoRef.current;
    const vigente = () => montadoRef.current && intentoRef.current === intento;
    setActiveField(field);

    try {
      // Nada hablando ni escuchando antes de empezar (incluida la escucha global de comandos)
      globalVoiceEngine.stopListening();
      await detenerVoz();
      await detenerEscucha();
      if (!vigente()) return;

      const permiso = await pedirPermisoMicrofono();
      if (!vigente()) return;
      if (permiso !== 'concedido') {
        showToast(
          permiso === 'denegado'
            ? 'Permite el uso del micrófono para dictar'
            : 'El dictado por voz no está disponible en este dispositivo',
          'warning'
        );
        return;
      }

      await hablar(`Dicta ${label}`);
      if (!vigente()) return;
      await esperar(PAUSA_ANTES_DE_ESCUCHAR_MS);
      if (!vigente()) return;

      const res = await escuchar({
        idioma: 'es-ES',
        maxMs: TIEMPO_MAX_ESCUCHA_MS,
        onEscuchando: () => {
          if (vigente()) globalVoiceEngine.triggerHapticVibration(60);
        },
      });
      if (!vigente() || res.estado === 'cancelado') return;

      if (res.estado === 'ok') {
        // El campo valida y avisa (válido / error); no se lee lo dictado (puede ser correo o teléfono)
        onText(res.alternativas[0]);
      } else if (res.estado === 'silencio') {
        showToast('No te escuché. Toca el micrófono e inténtalo de nuevo', 'warning');
      } else {
        showToast('El micrófono está ocupado. Inténtalo de nuevo', 'warning');
      }
    } catch (e) {
      console.log('[Dictado] error inesperado:', e);
      if (vigente()) showToast('No se pudo usar el micrófono', 'error');
    } finally {
      if (vigente()) {
        setActiveField(null);
        void detenerEscucha();
      }
    }
  };

  return { activeField, dictate, cancel };
}

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDoc,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import config from '../../firebase-applet-config.json';
import { ConfiguracionAnual } from '../types';

const app = initializeApp(config);

export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
export const googleProvider = new GoogleAuthProvider();

/**
 * Carga la configuración específica de un año (`configuracion/anual_{año}`),
 * con respaldo automático a `configuracion/anual` si aún no se ha creado ese año.
 */
export async function cargarConfiguracionAnio(
  anio: number | string
): Promise<ConfiguracionAnual | null> {
  const anioStr = String(anio);
  const snapAnio = await getDoc(doc(db, 'configuracion', `anual_${anioStr}`));
  if (snapAnio.exists()) {
    return snapAnio.data() as ConfiguracionAnual;
  }
  const snapBase = await getDoc(doc(db, 'configuracion', 'anual'));
  if (snapBase.exists()) {
    return snapBase.data() as ConfiguracionAnual;
  }
  return null;
}

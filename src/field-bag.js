import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Closed canvas props: an ochre objective case in the world and a smaller
// olive kit with a blue identification patch for the shop illustration.
export function fieldBag(kit = false) {
  const bag = new T.Group();
  const fabric = new T.MeshStandardMaterial({ color: kit ? 0x66684c : 0xb07b34, roughness: 0.9 });
  const webbing = new T.MeshStandardMaterial({ color: kit ? 0x393c2c : 0x39312a, roughness: 0.78 });
  const patch = new T.MeshStandardMaterial({ color: kit ? 0x456281 : 0xe4a635 });
  const thread = new T.MeshStandardMaterial({ color: 0xe0d9c0 });
  function piece(material, w, h, d, x, y, z, bevel = 0.005) {
    const mesh = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, bevel), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    bag.add(mesh);
    return mesh;
  }
  piece(fabric, 0.49, 0.27, 0.23, 0, 0.14, 0, 0.04);
  piece(webbing, 0.495, 0.015, 0.235, 0, 0.219, 0);
  piece(fabric, 0.27, 0.153, 0.055, 0, 0.13, 0.115, 0.015);
  for (const side of [-1, 1]) {
    piece(webbing, 0.042, 0.276, 0.24, 0.174 * side, 0.14, 0, 0.018);
    piece(webbing, 0.025, 0.05, 0.025, 0.072 * side, 0.29, 0);
  }
  piece(webbing, 0.17, 0.02, 0.03, 0, 0.314, 0);
  piece(patch, 0.128, 0.086, 0.007, 0, 0.14, 0.145);
  for (const x of [-0.022, 0.022]) piece(thread, 0.019, 0.065, 0.004, x, 0.14, 0.15).rotation.z = -0.32;
  return bag;
}

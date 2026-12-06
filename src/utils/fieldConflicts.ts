import * as Y from 'yjs';

export const FIELD_VERSIONS_KEY = 'field-versions-v1';

export interface FieldVersion {
  id: string;
  parentIds: string[];
  fieldKey: string;
  fieldLabel: string;
  value: string;
  authorLabel: string;
  deviceId: string;
  createdAt: number;
  epoch?: number;
}

export interface FieldConflict {
  fieldKey: string;
  fieldLabel: string;
  versions: FieldVersion[];
}

export function getDeviceIdentity(): { deviceId: string; authorLabel: string } {
  try {
    let deviceId = localStorage.getItem('statesync:device-id');
    if (!deviceId) {
      deviceId = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 12);
      localStorage.setItem('statesync:device-id', deviceId);
    }
    let authorLabel = localStorage.getItem('statesync:device-label');
    if (!authorLabel) {
      authorLabel = `Device ${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      localStorage.setItem('statesync:device-label', authorLabel);
    }
    return { deviceId, authorLabel };
  } catch {
    return { deviceId: 'local-device', authorLabel: 'This device' };
  }
}

function readAllFieldVersions(doc: Y.Doc): FieldVersion[] {
  const root = doc.getMap<unknown>(FIELD_VERSIONS_KEY);
  const versions: FieldVersion[] = [];

  for (const [, raw] of root.entries()) {
    if (!(raw instanceof Y.Map)) continue;
    const id = raw.get('id');
    const parentIds = raw.get('parentIds');
    const fieldKey = raw.get('fieldKey');
    const fieldLabel = raw.get('fieldLabel');
    const value = raw.get('value');
    const authorLabel = raw.get('authorLabel');
    const deviceId = raw.get('deviceId');
    const createdAt = raw.get('createdAt');
    const epoch = raw.get('epoch');

    if (
      typeof id === 'string' &&
      Array.isArray(parentIds) &&
      typeof fieldKey === 'string' &&
      typeof fieldLabel === 'string' &&
      typeof value === 'string' &&
      typeof authorLabel === 'string' &&
      typeof deviceId === 'string' &&
      typeof createdAt === 'number'
    ) {
      versions.push({
        id,
        parentIds: parentIds.filter((p): p is string => typeof p === 'string'),
        fieldKey,
        fieldLabel,
        value,
        authorLabel,
        deviceId,
        createdAt,
        epoch: typeof epoch === 'number' ? epoch : undefined,
      });
    }
  }

  return versions;
}

function writeFieldVersion(doc: Y.Doc, version: FieldVersion): void {
  const root = doc.getMap<unknown>(FIELD_VERSIONS_KEY);
  const entry = new Y.Map<unknown>();
  doc.transact(() => {
    root.set(version.id, entry);
    entry.set('id', version.id);
    entry.set('parentIds', version.parentIds);
    entry.set('fieldKey', version.fieldKey);
    entry.set('fieldLabel', version.fieldLabel);
    entry.set('value', version.value);
    entry.set('authorLabel', version.authorLabel);
    entry.set('deviceId', version.deviceId);
    entry.set('createdAt', version.createdAt);
    if (version.epoch !== undefined) entry.set('epoch', version.epoch);
  }, 'field-version-write');
}

/**
 * Records a device edit to a shared field in the per-field version DAG.
 * - If this device already owns the sole current leaf for `fieldKey`, it updates that leaf in-place
 *   (so typing character-by-character doesn't spam versions or self-conflict).
 * - If another device owns the current leaf (or no leaf exists yet), it creates a new version
 *   referencing the current leaf(s) as `parentIds`.
 * - If two devices edit the same field while offline, each creates a leaf with the same parentId,
 *   resulting in 2+ leaves on reconnect -> surfaced as a FieldConflict!
 */
export function recordFieldEdit(
  doc: Y.Doc,
  fieldKey: string,
  fieldLabel: string,
  value: string,
  currentEpoch = 0,
): void {
  const { deviceId, authorLabel } = getDeviceIdentity();
  const all = readAllFieldVersions(doc).filter((v) => v.fieldKey === fieldKey);
  const parentSet = new Set(all.flatMap((v) => v.parentIds));
  const leaves = all.filter((v) => !parentSet.has(v.id));

  // Only update in-place if this device created the sole leaf in the SAME edit epoch
  if (leaves.length === 1 && leaves[0].deviceId === deviceId && leaves[0].epoch === currentEpoch) {
    const root = doc.getMap<unknown>(FIELD_VERSIONS_KEY);
    const entry = root.get(leaves[0].id);
    if (entry instanceof Y.Map) {
      doc.transact(() => {
        entry.set('value', value);
        entry.set('fieldLabel', fieldLabel);
        entry.set('createdAt', Date.now());
      }, 'field-version-update');
      return;
    }
  }

  // If there is already a conflict (>1 leaf) and this device already has a leaf, update its own leaf
  if (leaves.length > 1) {
    const ownLeaf = leaves.find((l) => l.deviceId === deviceId);
    if (ownLeaf) {
      const root = doc.getMap<unknown>(FIELD_VERSIONS_KEY);
      const entry = root.get(ownLeaf.id);
      if (entry instanceof Y.Map) {
        doc.transact(() => {
          entry.set('value', value);
          entry.set('fieldLabel', fieldLabel);
          entry.set('createdAt', Date.now());
        }, 'field-version-update');
        return;
      }
    }
  }

  const version: FieldVersion = {
    id: `${fieldKey}:${doc.clientID.toString(36)}:${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)}`,
    parentIds: leaves.map((l) => l.id),
    fieldKey,
    fieldLabel,
    value,
    authorLabel,
    deviceId,
    createdAt: Date.now(),
    epoch: currentEpoch,
  };
  writeFieldVersion(doc, version);
}

/**
 * Returns all fields that currently have 2+ competing leaf versions with different values.
 * If two devices independently edited a field to the exact same value, no conflict is shown.
 */
export function readFieldConflicts(doc: Y.Doc): FieldConflict[] {
  const all = readAllFieldVersions(doc);
  const byKey = new Map<string, FieldVersion[]>();
  for (const v of all) {
    const list = byKey.get(v.fieldKey) ?? [];
    list.push(v);
    byKey.set(v.fieldKey, list);
  }

  const conflicts: FieldConflict[] = [];
  for (const [fieldKey, versions] of byKey.entries()) {
    const parentSet = new Set(versions.flatMap((v) => v.parentIds));
    const leaves = versions
      .filter((v) => !parentSet.has(v.id))
      .sort((a, b) => a.createdAt - b.createdAt);

    if (leaves.length > 1) {
      const distinctValues = new Set(leaves.map((l) => l.value));
      if (distinctValues.size > 1) {
        conflicts.push({
          fieldKey,
          fieldLabel: leaves[leaves.length - 1].fieldLabel,
          versions: leaves,
        });
      }
    }
  }

  return conflicts;
}

/**
 * Resolves a field conflict by creating a merge version whose `parentIds` include all current leaves.
 */
export function resolveFieldConflict(
  doc: Y.Doc,
  fieldKey: string,
  fieldLabel: string,
  chosenValue: string,
): void {
  const { deviceId, authorLabel } = getDeviceIdentity();
  const all = readAllFieldVersions(doc).filter((v) => v.fieldKey === fieldKey);
  const parentSet = new Set(all.flatMap((v) => v.parentIds));
  const leaves = all.filter((v) => !parentSet.has(v.id));

  const version: FieldVersion = {
    id: `${fieldKey}:resolved:${doc.clientID.toString(36)}:${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)}`,
    parentIds: leaves.map((l) => l.id),
    fieldKey,
    fieldLabel,
    value: chosenValue,
    authorLabel,
    deviceId,
    createdAt: Date.now(),
  };
  writeFieldVersion(doc, version);
}

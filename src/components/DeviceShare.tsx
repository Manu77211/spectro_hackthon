import { Check, Copy, QrCode, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { TextField } from './ui/TextField';

interface DeviceShareProps {
  shareUrl: string;
  roomInput: string;
  copied: boolean;
  copyMessage: string;
  onChangeRoomInput: (value: string) => void;
  onCopyLink: () => void;
  onJoinWorkspace: (event: React.FormEvent<HTMLFormElement>) => void;
}

export function DeviceShare({
  shareUrl,
  roomInput,
  copied,
  copyMessage,
  onChangeRoomInput,
  onCopyLink,
  onJoinWorkspace,
}: DeviceShareProps) {
  return (
    <Card id="workspace-tools">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <Smartphone size={18} style={{ color: 'var(--accent)' }} />
        <div>
          <h3 style={{ margin: 0, fontSize: 15 }}>Continue on another device</h3>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
            Scan the QR code or share the workspace link to resume live on another screen.
          </p>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: 12,
          borderRadius: 'var(--radius-md)',
          background: 'var(--bg-subtle)',
          border: '1px solid var(--border-subtle)',
          marginBottom: 14,
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            background: '#ffffff',
            padding: 8,
            borderRadius: 8,
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
          aria-label="Workspace QR code"
        >
          <QRCodeSVG value={shareUrl} size={84} level="M" />
        </div>

        <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
            <QrCode size={13} />
            <span>Scan to open this exact state</span>
          </div>
          <code
            style={{
              display: 'block',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              padding: '6px 8px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {shareUrl}
          </code>
          <Button variant="secondary" size="sm" onClick={onCopyLink}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied!' : 'Copy link'}
          </Button>
          {copyMessage && (
            <p style={{ margin: 0, fontSize: 11, color: 'var(--status-ok)' }} role="status">
              {copyMessage}
            </p>
          )}
        </div>
      </div>

      <form
        onSubmit={onJoinWorkspace}
        style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <TextField
            id="workspace-id"
            label="Switch or join workspace ID"
            value={roomInput}
            maxLength={64}
            placeholder="e.g. my-dashboard"
            onChange={onChangeRoomInput}
          />
        </div>
        <Button type="submit" variant="primary" size="md">
          Open
        </Button>
      </form>
    </Card>
  );
}

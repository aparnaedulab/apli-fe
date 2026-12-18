import { useEffect, useRef, useState } from 'react';
import type { CallCalls, CallJoin } from '../api/calls';

/** The few parts of Jitsi's embed this page uses. */
interface JitsiApi {
  addListener(event: string, fn: (...args: unknown[]) => void): void;
  executeCommand(command: string, ...args: unknown[]): void;
  dispose(): void;
}
type JitsiCtor = new (domain: string, options: Record<string, unknown>) => JitsiApi;
declare global {
  interface Window {
    JitsiMeetExternalAPI?: JitsiCtor;
  }
}

const loading = new Map<string, Promise<JitsiCtor>>();

/** Jitsi's embed script comes from the Jitsi server itself, once per page. */
function loadJitsi(domain: string) {
  let p = loading.get(domain);
  if (!p) {
    p = new Promise<JitsiCtor>((resolve, reject) => {
      if (window.JitsiMeetExternalAPI) return resolve(window.JitsiMeetExternalAPI);
      const s = document.createElement('script');
      s.src = `https://${domain}/external_api.js`;
      s.async = true;
      s.onload = () => (window.JitsiMeetExternalAPI ? resolve(window.JitsiMeetExternalAPI) : reject(new Error('no api')));
      s.onerror = () => reject(new Error('unreachable'));
      document.head.appendChild(s);
    });
    p.catch(() => loading.delete(domain));
    loading.set(domain, p);
  }
  return p;
}

/** What each side sees on the toolbar: what an interview needs, nothing to invite others or stream. */
const BUTTONS = ['microphone', 'camera', 'desktop', 'chat', 'raisehand', 'tileview', 'videoquality', 'select-background', 'settings', 'fullscreen', 'hangup'];

/**
 * The video call, from Jitsi, inside the page. The device check comes
 * first; an interviewer turns the lobby on as they come in, so anyone after
 * waits to be let in. While the call is on the page tells Apli.ai once a
 * minute, and once more on leaving, for attendance.
 */
export default function JitsiCall({ join, calls, onLeft }: { join: CallJoin; calls: CallCalls; onLeft: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [fail, setFail] = useState(false);
  const left = useRef(onLeft);
  left.current = onLeft;

  useEffect(() => {
    let api: JitsiApi | null = null;
    let gone = false;
    const leave = () => {
      if (gone) return;
      gone = true;
      void calls.leave(join.visitId);
    };
    loadJitsi(join.domain)
      .then((Jitsi) => {
        if (gone || !box.current) return;
        api = new Jitsi(join.domain, {
          roomName: join.room,
          jwt: join.pass ?? undefined,
          parentNode: box.current,
          width: '100%',
          height: '100%',
          userInfo: { displayName: join.name },
          configOverwrite: {
            prejoinConfig: { enabled: true },
            disableDeepLinking: true,
            disableInviteFunctions: true,
            hideConferenceSubject: true,
            // No browser-extension offers inside an interview.
            chromeExtensionBanner: null,
            toolbarButtons: join.moderator ? [...BUTTONS, 'participants-pane'] : BUTTONS,
            // Speaking time, for the interviewer.
            speakerStats: { disabled: !join.moderator },
          },
          interfaceConfigOverwrite: { SHOW_JITSI_WATERMARK: false, SHOW_WATERMARK_FOR_GUESTS: false, MOBILE_APP_PROMO: false },
        });
        api.addListener('videoConferenceJoined', () => {
          if (join.moderator) api?.executeCommand('toggleLobby', true);
        });
        const end = () => {
          leave();
          left.current();
        };
        api.addListener('readyToClose', end);
        api.addListener('videoConferenceLeft', end);
      })
      .catch(() => setFail(true));

    const beat = setInterval(() => void calls.beat(join.visitId).catch(() => undefined), 60_000);
    window.addEventListener('pagehide', leave);
    return () => {
      clearInterval(beat);
      window.removeEventListener('pagehide', leave);
      leave();
      api?.dispose();
    };
  }, [join, calls]);

  if (fail) {
    return (
      <div className="room-fail">
        <b>The video could not start.</b>
        <p>The video server did not answer. Check your connection and reload the page{join.state.fallback ? ', or use the meeting link below' : ''}.</p>
        {join.state.fallback && (
          <a className="sa-btn" href={join.state.fallback} target="_blank" rel="noreferrer">
            Open the meeting link
          </a>
        )}
      </div>
    );
  }
  return <div className="room-video" ref={box} />;
}

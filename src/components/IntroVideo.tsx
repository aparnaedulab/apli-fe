import { useEffect, useRef, useState } from 'react';
import { candidateApi, type Profile } from '../api/candidate';
import { ApiError } from '../api/client';

export const INTRO_SECONDS = 60;

/** The first recording format this browser can make. */
function recordingType(): string | undefined {
  const options = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return typeof MediaRecorder === 'undefined' ? undefined : options.find((t) => MediaRecorder.isTypeSupported(t));
}

type Stage = 'idle' | 'ready' | 'recording' | 'review' | 'saving';

/**
 * The student's own recorded introduction: up to a minute, recorded here,
 * watched back, kept or recorded again. Optional and never a gate: companies
 * they apply to see it beside their profile.
 */
export function IntroRecorder() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const onChange = setProfile;
  useEffect(() => {
    candidateApi
      .getProfile()
      .then(setProfile)
      .catch(() => undefined);
  }, []);
  const [stage, setStage] = useState<Stage>('idle');
  const [left, setLeft] = useState(INTRO_SECONDS);
  const [take, setTake] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const live = useRef<HTMLVideoElement | null>(null);
  const started = useRef(0);

  // The camera goes off when they leave.
  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  useEffect(() => {
    if (stage !== 'recording') return;
    const t = setInterval(() => {
      const l = Math.max(0, INTRO_SECONDS - Math.floor((Date.now() - started.current) / 1000));
      setLeft(l);
      if (l === 0 && recorder.current?.state === 'recording') recorder.current.stop();
    }, 250);
    return () => clearInterval(t);
  }, [stage]);

  function cameraOff() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }

  async function open() {
    setError(null);
    if (take) URL.revokeObjectURL(take.url);
    setTake(null);
    try {
      stream.current = stream.current ?? (await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: true }));
      setStage('ready');
      // The video element exists once the stage has drawn.
      setTimeout(() => {
        if (live.current) live.current.srcObject = stream.current;
      }, 0);
    } catch {
      setError('Allow the camera and microphone for this site, then try again.');
    }
  }

  function record() {
    const type = recordingType();
    if (!type || !stream.current) {
      setError('This browser cannot record video. Try Chrome, Edge or Firefox.');
      return;
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream.current, { mimeType: type, videoBitsPerSecond: 1_000_000 });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: type.split(';')[0] });
      const seconds = Math.min(INTRO_SECONDS, (Date.now() - started.current) / 1000);
      setTake({ blob, url: URL.createObjectURL(blob), seconds });
      setStage('review');
      cameraOff();
    };
    recorder.current = rec;
    started.current = Date.now();
    setLeft(INTRO_SECONDS);
    rec.start(1000);
    setStage('recording');
  }

  async function keep() {
    if (!take) return;
    setStage('saving');
    setError(null);
    try {
      onChange(await candidateApi.saveIntroVideo(take.blob, take.seconds));
      URL.revokeObjectURL(take.url);
      setTake(null);
      setStage('idle');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save it. Try again.');
      setStage('review');
    }
  }

  async function remove() {
    setError(null);
    try {
      onChange(await candidateApi.removeIntroVideo());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not remove it.');
    }
  }

  function cancel() {
    if (recorder.current?.state === 'recording') {
      recorder.current.onstop = null;
      recorder.current.stop();
    }
    cameraOff();
    if (take) URL.revokeObjectURL(take.url);
    setTake(null);
    setStage('idle');
  }

  if (!profile) return null;
  const saved = profile.introVideo;

  return (
    <div className="iv-intro">
      {error && <p className="sa-alert">{error}</p>}

      {stage === 'idle' && saved && (
        <>
          <video src={saved.url} controls preload="metadata" className="iv-intro-video" />
          <p className="iv-intro-note">
            {saved.seconds ? `${saved.seconds} seconds. ` : ''}Companies you apply to see this beside your profile.
          </p>
          <div className="pp-row">
            <button type="button" className="sa-btn is-small is-ghost" onClick={() => void open()}>
              Record again
            </button>
            <button type="button" className="sa-quiet" onClick={() => void remove()}>
              Remove it
            </button>
          </div>
        </>
      )}

      {stage === 'idle' && !saved && (
        <>
          <ul className="iv-intro-tips">
            <li>Who you are: your name, course and college or department.</li>
            <li>One thing you have built or done that you are proud of, and what you learnt.</li>
            <li>The kind of work you want next, and why.</li>
          </ul>
          <p className="iv-intro-note">
            Up to a minute. Optional: no company requires it, and you can record again or remove it any time.
          </p>
          <button type="button" className="sa-btn is-small" onClick={() => void open()}>
            Turn on the camera
          </button>
        </>
      )}

      {(stage === 'ready' || stage === 'recording') && (
        <>
          <div className="iv-intro-live">
            <video ref={live} autoPlay muted playsInline className="iv-intro-video" />
            {stage === 'recording' && (
              <span className={`iv-intro-clock ${left <= 10 ? 'is-low' : ''}`} aria-live="polite">
                ● {left}s
              </span>
            )}
          </div>
          <div className="pp-row">
            {stage === 'ready' ? (
              <button type="button" className="sa-btn is-small" onClick={record}>
                Start recording
              </button>
            ) : (
              <button type="button" className="sa-btn is-small" onClick={() => recorder.current?.stop()}>
                Stop
              </button>
            )}
            <button type="button" className="sa-quiet" onClick={cancel}>
              Cancel
            </button>
          </div>
        </>
      )}

      {(stage === 'review' || stage === 'saving') && take && (
        <>
          <video src={take.url} controls className="iv-intro-video" />
          <p className="iv-intro-note">{Math.round(take.seconds)} seconds. Watch it back, then keep it or record again.</p>
          <div className="pp-row">
            <button type="button" className="sa-btn is-small" disabled={stage === 'saving'} onClick={() => void keep()}>
              {stage === 'saving' ? 'Saving…' : 'Keep this one'}
            </button>
            <button type="button" className="sa-btn is-small is-ghost" disabled={stage === 'saving'} onClick={() => void open()}>
              Record again
            </button>
            <button type="button" className="sa-quiet" disabled={stage === 'saving'} onClick={cancel}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** For a company: the student's introduction, when there is one. */
export function IntroPlayer({ video, name }: { video: { url: string; seconds: number | null }; name: string }) {
  return (
    <section className="sa-panel is-white iv-intro is-company">
      <h2>{name}'s introduction</h2>
      <video src={video.url} controls preload="metadata" className="iv-intro-video" />
      {video.seconds ? <p className="iv-intro-note">{video.seconds} seconds, recorded by the student.</p> : null}
    </section>
  );
}

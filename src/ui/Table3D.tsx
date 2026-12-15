import { useEffect, useRef, useState } from 'react';
import type { LegalPrompt, TableView } from '../core/types';
import type { TableScene as TableSceneType } from '../render/TableScene';

interface Table3DProps {
  view: TableView;
  prompt: LegalPrompt | null;
  riichiMode: boolean;
  resetToken: number;
  onTileClick: (code: string, isDrawn: boolean) => void;
  onBackend: (backend: 'WebGPU' | 'WebGL2') => void;
  onReady: () => void;
  onError: (message: string) => void;
}

export function Table3D({
  view,
  prompt,
  riichiMode,
  resetToken,
  onTileClick,
  onBackend,
  onReady,
  onError,
}: Table3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TableSceneType | null>(null);
  const latest = useRef({ view, prompt, riichiMode, resetToken, onTileClick, onBackend, onReady, onError });
  latest.current = { view, prompt, riichiMode, resetToken, onTileClick, onBackend, onReady, onError };

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setErrorText('');

    (async () => {
      try {
        const module = await import('../render/TableScene');
        if (cancelled || !containerRef.current) return;
        const scene = new module.TableScene(containerRef.current, {
          onTileClick: (code, isDrawn) => latest.current.onTileClick(code, isDrawn),
          onBackend: (backend) => latest.current.onBackend(backend),
          onReady: () => {
            if (cancelled) return;
            setStatus('ready');
            latest.current.onReady();
          },
        });
        sceneRef.current = scene;
        scene.setState(latest.current.view, latest.current.prompt, latest.current.riichiMode);
        await scene.init();
        if (cancelled) return;
        const current = latest.current;
        scene.setState(current.view, current.prompt, current.riichiMode);
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : String(error);
        setStatus('error');
        setErrorText(message);
        latest.current.onError(message);
      }
    })();

    return () => {
      cancelled = true;
      const scene = sceneRef.current;
      sceneRef.current = null;
      if (scene) scene.dispose();
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setState(view, prompt, riichiMode);
  }, [view, prompt, riichiMode]);

  useEffect(() => {
    if (resetToken > 0) sceneRef.current?.resetCamera();
  }, [resetToken]);

  return (
    <div className="table3d-root">
      <div ref={containerRef} className="table3d-canvas" />
      {status === 'loading' && <div className="table3d-status">正在初始化 3D 自动麻将桌…</div>}
      {status === 'error' && (
        <div className="table3d-status table3d-status--error">3D 场景初始化失败：{errorText}</div>
      )}
    </div>
  );
}

export const MAX_PORTFOLIO_MEDIA = 5;
export const MAX_VIDEO_DURATION_SECONDS = 15;
const MAX_IMAGE_DIM = 1440;
const TARGET_VIDEO_COMPRESSION_THRESHOLD_BYTES = 1_500_000;

export const PORTFOLIO_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
export const PORTFOLIO_VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov'];

export function isVideoFile(file: File): boolean {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    return file.type.startsWith('video/') || PORTFOLIO_VIDEO_EXTENSIONS.includes(ext);
}

export function isImageFile(file: File): boolean {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    return file.type.startsWith('image/') || PORTFOLIO_IMAGE_EXTENSIONS.includes(ext);
}

export function getVideoDurationSeconds(file: File): Promise<number> {
    return new Promise((resolve, reject) => {
        if (typeof document === 'undefined') {
            reject(new Error('Browser environment required'));
            return;
        }
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;

        const cleanup = () => {
            URL.revokeObjectURL(url);
            video.removeAttribute('src');
        };

        video.onloadedmetadata = () => {
            const dur = Number(video.duration);
            cleanup();
            if (!Number.isFinite(dur) || dur <= 0) {
                reject(new Error('Durasi video tidak dapat dibaca.'));
            } else {
                resolve(dur);
            }
        };

        video.onerror = () => {
            cleanup();
            reject(new Error('Berkas video tidak valid atau format tidak didukung browser.'));
        };

        video.src = url;
    });
}

export async function compressImageFile(file: File): Promise<File> {
    if (typeof document === 'undefined' || !isImageFile(file)) return file;
    if (file.size <= 350 * 1024) return file;

    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const img = new window.Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(img.width, img.height, 1));
            const targetW = Math.max(1, Math.round(img.width * scale));
            const targetH = Math.max(1, Math.round(img.height * scale));

            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                resolve(file);
                return;
            }
            ctx.drawImage(img, 0, 0, targetW, targetH);

            canvas.toBlob(
                (blob) => {
                    if (!blob || blob.size >= file.size) {
                        resolve(file);
                        return;
                    }
                    const baseName = file.name.replace(/\.[^/.]+$/, '');
                    resolve(new File([blob], `${baseName}.webp`, { type: 'image/webp' }));
                },
                'image/webp',
                0.82
            );
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(file);
        };
        img.src = url;
    });
}

function pickSupportedVideoMime(): string | null {
    if (typeof MediaRecorder === 'undefined') return null;
    const candidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4',
    ];
    for (const mime of candidates) {
        if (MediaRecorder.isTypeSupported(mime)) {
            return mime;
        }
    }
    return null;
}

export async function compressVideoFile(
    file: File,
    onProgress?: (pct: number) => void
): Promise<File> {
    if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
        return file;
    }

    const mimeType = pickSupportedVideoMime();
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!mimeType || (file.size <= TARGET_VIDEO_COMPRESSION_THRESHOLD_BYTES && (ext === 'mp4' || ext === 'webm'))) {
        onProgress?.(100);
        return file;
    }

    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';

        let finished = false;
        const cleanup = () => {
            URL.revokeObjectURL(url);
            video.pause();
            video.removeAttribute('src');
        };

        const finishWith = (result: File) => {
            if (finished) return;
            finished = true;
            cleanup();
            onProgress?.(100);
            resolve(result);
        };

        video.onerror = () => finishWith(file);

        video.onloadedmetadata = async () => {
            const duration = Math.min(Number(video.duration) || MAX_VIDEO_DURATION_SECONDS, MAX_VIDEO_DURATION_SECONDS);
            const srcW = video.videoWidth || 720;
            const srcH = video.videoHeight || 720;
            const scale = Math.min(1, 720 / Math.max(srcW, srcH, 1));
            const outW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
            const outH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

            const canvas = document.createElement('canvas');
            canvas.width = outW;
            canvas.height = outH;
            const ctx = canvas.getContext('2d');
            if (!ctx || typeof canvas.captureStream !== 'function') {
                finishWith(file);
                return;
            }

            const stream = canvas.captureStream(24);
            const chunks: BlobPart[] = [];
            let recorder: MediaRecorder;
            try {
                recorder = new MediaRecorder(stream, {
                    mimeType,
                    videoBitsPerSecond: 950_000,
                });
            } catch {
                finishWith(file);
                return;
            }

            recorder.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) {
                    chunks.push(ev.data);
                }
            };

            recorder.onstop = () => {
                const outputMime = mimeType.includes('mp4') ? 'video/mp4' : 'video/webm';
                const outExt = outputMime === 'video/mp4' ? 'mp4' : 'webm';
                const blob = new Blob(chunks, { type: outputMime });
                if (blob.size > 0 && (blob.size < file.size || ext === 'mov')) {
                    const baseName = file.name.replace(/\.[^/.]+$/, '');
                    finishWith(new File([blob], `${baseName}.${outExt}`, { type: outputMime }));
                } else {
                    finishWith(file);
                }
            };

            let rafId = 0;
            const drawFrame = () => {
                if (finished || video.paused || video.ended) return;
                ctx.drawImage(video, 0, 0, outW, outH);
                if (duration > 0) {
                    const pct = Math.min(98, Math.round((video.currentTime / duration) * 100));
                    onProgress?.(pct);
                }
                if (video.currentTime >= MAX_VIDEO_DURATION_SECONDS) {
                    video.pause();
                    if (recorder.state === 'recording') recorder.stop();
                    return;
                }
                rafId = requestAnimationFrame(drawFrame);
            };

            video.onended = () => {
                cancelAnimationFrame(rafId);
                if (recorder.state === 'recording') recorder.stop();
            };

            try {
                recorder.start(250);
                await video.play();
                drawFrame();
            } catch {
                cancelAnimationFrame(rafId);
                if (recorder.state === 'recording') {
                    try { recorder.stop(); } catch { finishWith(file); }
                } else {
                    finishWith(file);
                }
            }
        };

        video.src = url;
    });
}

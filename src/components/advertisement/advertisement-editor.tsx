"use client";

import { ArrowLeft, ImagePlus, Link2, LockKeyhole, Tag, Upload } from "lucide-react";
import { useEffect, useState } from "react";

import { CELL_SIZE } from "@/lib/config/mural";
import type { CellRect } from "@/lib/domain/geometry";
import { formatBRL } from "@/lib/domain/money";
import type { PriceQuote } from "@/lib/domain/pricing";

export type AdvertisementDraft = CellRect & {
  id: string;
  title: string;
  description: string;
  destinationUrl: string;
  imageUrl: string;
  displayMode: "NORMAL";
};

export type AdvertisementPreview = Pick<AdvertisementDraft, "imageUrl" | "displayMode">;

type AdvertisementEditorProps = {
  area: CellRect;
  quote: PriceQuote;
  onBack: () => void;
  onReserve: (draft: AdvertisementDraft, file: File) => void | Promise<void>;
  onPreviewChange?: (preview: AdvertisementPreview | null) => void;
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

function isValidUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export default function AdvertisementEditor({ area, quote, onBack, onReserve, onPreviewChange }: AdvertisementEditorProps) {
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [title, setTitle] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    onPreviewChange?.(sourceUrl ? { imageUrl: sourceUrl, displayMode: "NORMAL" } : null);
    return () => onPreviewChange?.(null);
  }, [onPreviewChange, sourceUrl]);

  useEffect(() => () => {
    if (sourceUrl.startsWith("blob:")) URL.revokeObjectURL(sourceUrl);
  }, [sourceUrl]);

  function handleFileChange(nextFile: File | undefined) {
    setError("");
    if (!nextFile) return;
    const accepted = ACCEPTED_TYPES.includes(nextFile.type) || /\.(png|jpe?g|webp|svg)$/i.test(nextFile.name);
    if (!accepted) return setError("Use uma imagem PNG, JPG, WebP ou SVG.");
    if (nextFile.size > MAX_FILE_SIZE) return setError("A imagem precisa ter no máximo 5 MB.");
    if (sourceUrl.startsWith("blob:")) URL.revokeObjectURL(sourceUrl);
    setFile(nextFile);
    setSourceUrl(URL.createObjectURL(nextFile));
  }

  async function handleReserve() {
    setError("");
    if (!file || !sourceUrl) return setError("Escolha uma imagem para o seu espaço.");
    if (!title.trim()) return setError("Informe o nome que aparecerá no anúncio.");
    if (!isValidUrl(destinationUrl.trim())) return setError("Informe um link público usando HTTPS.");
    setPending(true);
    try {
      await onReserve({
        ...area,
        id: crypto.randomUUID(),
        title: title.trim(),
        description: "",
        destinationUrl: destinationUrl.trim(),
        imageUrl: sourceUrl,
        displayMode: "NORMAL",
      }, file);
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : "Não foi possível continuar.");
      setPending(false);
    }
  }

  const pixelCount = area.width * area.height * CELL_SIZE * CELL_SIZE;
  return (
    <div className="advertisement-editor">
      <div className="editor-header">
        <div><span className="eyebrow"><ImagePlus size={13} /> Seu anúncio</span><h4>Finalize seu espaço</h4></div>
        <span className="editor-price">{formatBRL(quote.finalPriceCents)}</span>
      </div>
      <div className="purchase-summary">
        <span>{area.width * CELL_SIZE} × {area.height * CELL_SIZE} px</span>
        <span>{new Intl.NumberFormat("pt-BR").format(pixelCount)} pixels</span>
        {quote.sizeDiscountCents > 0 && <strong>Você economiza {formatBRL(quote.sizeDiscountCents)}</strong>}
      </div>
      <label className="upload-dropzone">
        <Upload size={17} />
        <span>{file ? file.name : "Escolher imagem"}</span>
        <small>Ela será centralizada e preencherá todo o quadrado automaticamente.</small>
        <input type="file" accept={ACCEPTED_TYPES.join(",")} onChange={(event) => {
          handleFileChange(event.target.files?.[0]);
          event.currentTarget.value = "";
        }} />
      </label>
      <div className="editor-fields">
        <label><span className="field-label-icon"><Tag size={13} /> Nome do anúncio</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Noctral Spy" maxLength={80} autoComplete="organization" />
          <small>Este nome aparece no mural e no seu dashboard.</small>
        </label>
        <label><span className="field-label-icon"><Link2 size={13} /> Link de destino</span>
          <input value={destinationUrl} onChange={(event) => setDestinationUrl(event.target.value)} placeholder="https://seusite.com" inputMode="url" />
        </label>
      </div>
      {error && <div className="selection-alert error">{error}</div>}
      <div className="editor-actions">
        <button type="button" className="text-button" disabled={pending} onClick={onBack}><ArrowLeft size={14} /> Voltar</button>
        <button type="button" className="primary-button" disabled={pending} onClick={handleReserve}>
          {pending ? "Preparando pagamento..." : "Pagar com Pix"} <LockKeyhole size={15} />
        </button>
      </div>
      <p className="editor-local-note">O valor fica congelado por 30 minutos; a área só é ocupada após o Pix aprovado.</p>
    </div>
  );
}

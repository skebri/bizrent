import {
  AlignmentType,
  BorderStyle,
  Document,
  Header,
  HorizontalPositionRelativeFrom,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalPositionRelativeFrom,
  WidthType,
} from "docx";
import { imageSize } from "image-size";
import { BAND_JPG_BASE64, LOGO_JPG_BASE64 } from "./assets";
import type { Offer } from "./types";

const BLUE = "4A86C8";
const FONT = "Calibri";
const A4 = { width: 11906, height: 16838 }; // twips
const EMU_PER_CM = 360000;
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };

const num = (n: number) => n.toLocaleString("sr-RS");
const text = (t: string, opts: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {}) =>
  new TextRun({ text: t, font: FONT, size: opts.size ?? 24, bold: opts.bold, color: opts.color, italics: opts.italics });
const blank = (after = 0) => new Paragraph({ spacing: { after }, children: [text("")] });

function spec(label: string, value: string | number | null): Paragraph {
  return new Paragraph({
    spacing: { after: 40 },
    children: value == null || value === "" ? [text("")] : [text(`${label}: `, { size: 26 }), text(String(value), { size: 26, bold: true })],
  });
}

function jpegOrPng(data: Buffer): "jpg" | "png" | null {
  if (data[0] === 0xff && data[1] === 0xd8) return "jpg";
  if (data[0] === 0x89 && data[1] === 0x50) return "png";
  return null;
}

/** Builds the editable Word offer. `photo` is the listing photo, or null when it could not be loaded. */
export async function buildOfferDocx(offer: Offer, photo: Buffer | null): Promise<Buffer> {
  const { car } = offer;

  // Blue/red band down the left edge of every page, behind the text.
  const band = new ImageRun({
    type: "jpg",
    data: Buffer.from(BAND_JPG_BASE64, "base64"),
    transformation: { width: 34, height: 1123 },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: Math.round(0.45 * EMU_PER_CM) },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
      behindDocument: true,
      allowOverlap: true,
    },
  });

  const specs: [string, string | number | null][] = [
    ["Marka", car.brand],
    ["Model", car.model],
    ["Zapremina motora", car.engineCcm != null ? `${num(car.engineCcm)}ccm` : null],
    ["Snaga motora", car.powerKw != null ? `${car.powerKw}kW` : null],
    ["Gorivo", car.fuel],
    ["Menjač", car.gearbox],
    ["Godina proizvodnje", car.year],
    ["Boja", car.color],
    ["Broj sedišta", car.seats],
    ["Kilometraža", car.mileageKm != null ? `${num(car.mileageKm)}km` : null],
  ];
  const present = specs.filter(([, v]) => v != null && v !== "");
  const rows: TableRow[] = [];
  for (let i = 0; i < present.length; i += 2) {
    rows.push(
      new TableRow({
        children: [present[i], present[i + 1]].map(
          (pair) =>
            new TableCell({
              borders: NO_BORDERS,
              width: { size: 50, type: WidthType.PERCENTAGE },
              children: [pair ? spec(pair[0], pair[1]) : blank()],
            }),
        ),
      }),
    );
  }

  let photoBlock: Paragraph;
  const kind = photo ? jpegOrPng(photo) : null;
  if (photo && kind) {
    const size = imageSize(photo);
    const width = 520;
    const height = Math.round((width * (size.height ?? 3)) / (size.width ?? 4));
    photoBlock = new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 300, after: 300 },
      children: [new ImageRun({ type: kind, data: photo, transformation: { width, height: Math.min(height, 400) } })],
    });
  } else {
    photoBlock = new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 1200, after: 1200 },
      children: [text("[Ovde ubaciti fotografiju vozila]", { color: "999999", italics: true })],
    });
  }

  const page1: (Paragraph | Table)[] = [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { ...NO_BORDERS, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: NO_BORDERS,
              width: { size: 62, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  children: [
                    new ImageRun({
                      type: "jpg",
                      data: Buffer.from(LOGO_JPG_BASE64, "base64"),
                      transformation: { width: 250, height: 22 },
                    }),
                  ],
                }),
                ...["Biz rent sharing economy doo", "PIB-111265460", "MB-21452092", "Bulevar JNA 123V, Beograd, Voždovac"].map(
                  (line) => new Paragraph({ children: [text(line, { size: 18, bold: true })] }),
                ),
              ],
            }),
            // Brand wordmark, top right, as on the hand-made offers. Plain text so it can be replaced with a logo.
            new TableCell({
              borders: NO_BORDERS,
              width: { size: 38, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: { before: 120 },
                  children: [
                    new TextRun({ text: (car.brand ?? "").toUpperCase(), font: FONT, size: 44, bold: true, characterSpacing: 80 }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
    blank(300),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: offer.clientName ? 60 : 400 },
      children: [text(`${offer.productTitle} (Ponuda br. ${offer.offerNumber})`, { size: 40, bold: true })],
    }),
    ...(offer.clientName
      ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 400 }, children: [text(`Klijent: ${offer.clientName}`)] })]
      : []),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { ...NO_BORDERS, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER }, rows }),
    photoBlock,
  ];
  if (offer.serviceLevel === "full") {
    page1.push(
      new Paragraph({ children: [text("Održavanje i servis:", { size: 28, bold: true, color: BLUE })] }),
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        children: [
          text(
            `Servisni interval je na svakih ${num(offer.serviceIntervalKm)}km ili najkasnije godinu dana, u zavisnosti od toga šta pre nastupi. Sve dodatne informacije koje klijent želi da zna može pročitati u servisnoj knjižici i uputstvu za korišćenje vozila koje se daje uz svaki auto ili kontaktirati `,
            { bold: true },
          ),
          text("Mobility Manager-a", { bold: true, italics: true, color: BLUE }),
          text(".", { bold: true }),
        ],
      }),
    );
  }

  const page2: Paragraph[] = [
    new Paragraph({ children: [new PageBreak(), text("Ponuda:", { size: 28, bold: true, color: BLUE })] }),
    ...offer.summary.map(
      (line) =>
        new Paragraph({
          indent: { left: 500 },
          spacing: { after: 40 },
          children: [
            text(`➢ ${line.label}: `, { size: 26 }),
            text(line.value, { size: 26, bold: true }),
            ...(line.suffix ? [text(` ${line.suffix}`, { size: 26 })] : []),
          ],
        }),
    ),
    blank(300),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 300 },
      children: [text(offer.packageName, { size: 28, bold: true, color: BLUE })],
    }),
  ];
  for (const item of offer.packageItems) {
    page2.push(new Paragraph({ bullet: { level: 0 }, children: [text(item.title, { bold: true })] }));
    const lines = item.text.split("\n");
    lines.forEach((line, i) =>
      page2.push(
        new Paragraph({ indent: { left: 720 }, spacing: { after: i === lines.length - 1 ? 200 : 0 }, children: [text(line)] }),
      ),
    );
  }

  const page3: Paragraph[] = [];
  if (car.equipment.length > 0) {
    page3.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 300 },
        children: [new PageBreak(), text("OPREMA", { size: 28, bold: true, color: BLUE })],
      }),
      ...car.equipment.map((e) => new Paragraph({ bullet: { level: 0 }, children: [text(e, { size: 22 })] })),
    );
  }

  const doc = new Document({
    creator: "BizRent",
    title: `${offer.productTitle} ponuda ${offer.offerNumber}`,
    sections: [
      {
        properties: {
          page: {
            size: { width: A4.width, height: A4.height },
            margin: { top: 850, bottom: 850, left: 1500, right: 1000, header: 0 },
          },
        },
        headers: { default: new Header({ children: [new Paragraph({ children: [band] })] }) },
        children: [...page1, ...page2, ...page3],
      },
    ],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}

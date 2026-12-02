import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import {
  processarItensPacote,
  calcularResumosConsolidados,
  formatarDimensao,
  formatarBitola,
  calcularVolumeM3,
  calcularMetrosLineares
} from './cubagemEngine';
import { useConfigStore } from '../store/useConfigStore';

// Configurar as fontes
if (pdfMake && (pdfFonts as any)?.pdfMake?.vfs) {
  (pdfMake as any).vfs = (pdfFonts as any).pdfMake.vfs;
}

export const gerarPdfRomaneio = (romaneio: any, pacotes: any[]) => {
  const content: Record<string, unknown>[] = [];
  const exibirMetragensExtras = useConfigStore.getState().exibirMetragensExtras;

  const totalMlCalculado = pacotes.reduce((acc, p) => acc + (Number(p.total_ml) || 0), 0);
  const totalM2Calculado = pacotes.reduce((acc, p) => acc + (Number(p.total_m2) || 0), 0);
  const totalM3Calculado = pacotes.reduce((acc, p) => acc + (Number(p.total_m3) || 0), 0);

  // Computar espécies distintas dos pacotes (com fallback para a espécie global para dados legados)
  const temEspecieNosPacotes = pacotes.some(p => p.especie);
  const especiesDistintas = temEspecieNosPacotes
    ? Array.from(new Set(pacotes.map(p => p.especie).filter(Boolean))).join(', ')
    : (romaneio.especie || 'Sem espécie');

  // Lógica de resumos consolidados por Espécie e por Bitola (Seção) para o PDF usando o motor unificado
  const resumos = calcularResumosConsolidados(pacotes, romaneio.tipo_romaneio);

  // Cabeçalho
  content.push({
    columns: [
      {
        text: 'MT PRO Sistema de Romaneios',
        fontSize: 20,
        bold: true,
        color: '#059669',
        margin: [0, 0, 0, 8]
      },
      {
        text: `Romaneio Nº: ${romaneio.id.toString().padStart(5, '0')}`,
        fontSize: 16,
        bold: true,
        alignment: 'right',
        margin: [0, 0, 0, 8]
      }
    ]
  });

  // Dados Gerais
  content.push({
    table: {
      widths: ['*', '*', '*'],
      body: [
        [
          { text: 'Cliente', bold: true, fontSize: 10, color: '#4b5563', border: [false, false, false, false] },
          { text: 'Espécie(s)', bold: true, fontSize: 10, color: '#4b5563', border: [false, false, false, false] },
          { text: 'Data', bold: true, fontSize: 10, color: '#4b5563', border: [false, false, false, false] }
        ],
        [
          { text: romaneio.cliente, fontSize: 12, bold: true, border: [false, false, false, false] },
          { text: especiesDistintas, fontSize: 12, bold: true, border: [false, false, false, false] },
          { text: romaneio.data ? romaneio.data.split('T')[0].split('-').reverse().join('/') : '', fontSize: 12, bold: true, border: [false, false, false, false] }
        ]
      ]
    },
    margin: [0, 10, 0, 20],
    layout: {
      defaultBorder: false,
      paddingTop: () => 2,
      paddingBottom: () => 2
    }
  });

  // Pacotes
  pacotes.forEach((pacote) => {
    const especieNome = pacote.especie || romaneio.especie || 'Sem espécie';
    content.push({
      text: `Pacote Nº ${pacote.numero_pacote} - Espécie: ${especieNome}`,
      fontSize: 13,
      bold: true,
      color: '#047857',
      margin: [0, 15, 0, 5]
    });

    const { normais, abertos } = processarItensPacote(pacote.itens, romaneio.tipo_romaneio);
    const totalPecasPacote = pacote.itens?.reduce((acc: number, item: any) => acc + (Number(item.quantidade) || 0), 0) || 0;

    // Tabela de Larguras Abertas
    if (abertos.length > 0) {
      const headerAbertos: Record<string, unknown>[] = [
        { text: 'Esp(cm)', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
        { text: romaneio.tipo_romaneio === 'pes' ? 'Comp(pés)' : 'Comp(m)', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
        { text: 'Larguras (cm)', bold: true, fillColor: '#e0f2fe', color: '#0284c7', alignment: 'left' },
        { text: 'Soma Larguras (cm)', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
      ];
      if (exibirMetragensExtras) {
        headerAbertos.push({ text: 'ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
        headerAbertos.push({ text: 'M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
      }
      headerAbertos.push({ text: 'M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

      const bodyAbertos: Record<string, unknown>[][] = [headerAbertos];

      abertos.forEach(grupo => {
        const somaLarguras = grupo.soma_larguras || grupo.larguras.reduce((a: number, b: number) => a + b, 0);
        const largurasText = grupo.larguras.map(formatarDimensao).join(', ');
        
        const rowAbertos: Record<string, unknown>[] = [
          { text: formatarDimensao(grupo.espessura), alignment: 'center' },
          { text: grupo.comprimento.toFixed(2).replace('.', ','), alignment: 'center' },
          { text: largurasText, alignment: 'left', color: '#4b5563' },
          { text: somaLarguras.toString().replace('.', ','), alignment: 'center', bold: true }
        ];
        if (exibirMetragensExtras) {
          rowAbertos.push({ text: grupo.volume_ml.toFixed(2).replace('.', ','), alignment: 'center' });
          rowAbertos.push({ text: (grupo.volume_m2 || 0).toFixed(2).replace('.', ','), alignment: 'center' });
        }
        rowAbertos.push({ text: grupo.volume_m3.toFixed(3).replace('.', ','), alignment: 'center', color: '#047857' });
        
        bodyAbertos.push(rowAbertos);
      });

      content.push({
        table: {
          headerRows: 1,
          widths: exibirMetragensExtras ? ['auto', 'auto', '*', 'auto', 'auto', 'auto', 'auto'] : ['auto', 'auto', '*', 'auto', 'auto'],
          body: bodyAbertos
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 10]
      });
    }

    // Tabela Normal
    if (normais.length > 0) {
      normais.sort((a, b) => {
        const espA = Number(a.espessura) || 0;
        const espB = Number(b.espessura) || 0;
        if (espA !== espB) return espA - espB;

        const largA = Number(a.largura) || 0;
        const largB = Number(b.largura) || 0;
        if (largA !== largB) return largA - largB;

        const compA = Number(a.comprimento) || 0;
        const compB = Number(b.comprimento) || 0;
        return compA - compB;
      });

      const headers = [
        { text: 'Item', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
        { text: 'Espessura (cm)', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
        { text: 'Largura (cm)', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
        { text: romaneio.tipo_romaneio === 'pes' ? 'Comprimento (pés)' : 'Comprimento (m)', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
        { text: 'Qtd', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
      ];
      if (exibirMetragensExtras) {
        headers.push({ text: 'ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
        headers.push({ text: 'M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
      }
      headers.push({ text: 'M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

      const bodyNormais: Record<string, unknown>[][] = [ headers ];

      normais.forEach((item: any, idx: number) => {
        const cMetros = romaneio.tipo_romaneio === 'pes' ? item.comprimento * 0.3048 : item.comprimento;
        const m3 = (item.espessura / 100) * (item.largura / 100) * cMetros * item.quantidade;
        const m2 = (item.largura / 100) * cMetros * item.quantidade;
        const ml = cMetros * item.quantidade;

        const row: any[] = [
          { text: (idx + 1).toString(), alignment: 'center' },
          { text: formatarDimensao(item.espessura), alignment: 'center' },
          { text: formatarDimensao(item.largura), alignment: 'center' },
          { text: romaneio.tipo_romaneio === 'pes' ? item.comprimento.toString().replace('.', ',') : item.comprimento.toFixed(2).replace('.', ','), alignment: 'center' },
          { text: item.quantidade.toString(), alignment: 'center', bold: true }
        ];
        if (exibirMetragensExtras) {
          row.push({ text: ml.toFixed(2).replace('.', ','), alignment: 'center' });
          row.push({ text: m2.toFixed(2).replace('.', ','), alignment: 'center' });
        }
        row.push({ text: m3.toFixed(3).replace('.', ','), alignment: 'center', color: '#047857' });

        bodyNormais.push(row);
      });

      content.push({
        table: {
          headerRows: 1,
          widths: exibirMetragensExtras ? ['auto', '*', '*', '*', 'auto', '*', '*', '*'] : ['auto', '*', '*', '*', 'auto', '*'],
          body: bodyNormais
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 10]
      });
    }

    const totalSomaLargurasPacote = abertos.reduce((acc: number, g: any) => acc + (Number(g.soma_larguras) || g.larguras.reduce((a: number, b: number) => a + b, 0)), 0);
    const labelTotalPacote = romaneio.tipo_romaneio === 'aberta' && abertos.length > 0
      ? `${totalSomaLargurasPacote.toString().replace('.', ',')} cm`
      : `${totalPecasPacote} pçs`;

    const rowTotais = [
      { text: `TOTAIS DO PACOTE ${pacote.numero_pacote}`, bold: true, alignment: 'right', fillColor: '#f9fafb' },
      { text: labelTotalPacote, bold: true, alignment: 'center', fillColor: '#f9fafb' }
    ];
    if (exibirMetragensExtras) {
      rowTotais.push({ text: `${pacote.total_ml.toFixed(2).replace('.', ',')} ML`, bold: true, alignment: 'center', fillColor: '#f9fafb' } as any);
      rowTotais.push({ text: `${(pacote.total_m2 || 0).toFixed(2).replace('.', ',')} M²`, bold: true, alignment: 'center', fillColor: '#f9fafb' } as any);
    }
    rowTotais.push({ text: `${pacote.total_m3.toFixed(3).replace('.', ',')} M³`, bold: true, alignment: 'center', fillColor: '#ecfdf5', color: '#047857' } as any);

    // Tabela de Totais do Pacote
    content.push({
      table: {
        widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto'],
        body: [
          rowTotais
        ]
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 20]
    });
  });

  const rowTotalGeral = [
    { text: 'TOTAL GERAL DO ROMANEIO', bold: true, alignment: 'right', fontSize: 13 } as any
  ];
  if (exibirMetragensExtras) {
    rowTotalGeral.push({ text: `${totalMlCalculado.toFixed(2).replace('.', ',')} ML`, bold: true, alignment: 'center', fontSize: 13 } as any);
    rowTotalGeral.push({ text: `${totalM2Calculado.toFixed(2).replace('.', ',')} M²`, bold: true, alignment: 'center', fontSize: 13 } as any);
  }
  rowTotalGeral.push({ text: `${totalM3Calculado.toFixed(3).replace('.', ',')} M³`, bold: true, alignment: 'center', fontSize: 13, color: '#047857', fillColor: '#ecfdf5' } as any);

  // Totais Gerais
  content.push({
    margin: [0, 30, 0, 0],
    table: {
      widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto'] : ['*', 'auto'],
      body: [
        rowTotalGeral
      ]
    },
    layout: 'noBorders'
  });

  // Forçar quebra de página para o Resumo Consolidado (BI)
  content.push({ text: '', pageBreak: 'before' });

  content.push({
    text: 'RESUMO CONSOLIDADO DO ROMANEIO',
    fontSize: 16,
    bold: true,
    color: '#059669',
    margin: [0, 0, 0, 15],
    alignment: 'center'
  });

  // Tabela por Espécie
  const headerEspecie = [
    { text: 'Espécie', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
  ];
  if (exibirMetragensExtras) {
    headerEspecie.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerEspecie.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  }
  headerEspecie.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  headerEspecie.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

  const bodyEspecie: Record<string, unknown>[][] = [ headerEspecie ];

  resumos.porEspecie.forEach(item => {
    const row = [
      { text: item.especie, bold: true, alignment: 'left' }
    ];
    if (exibirMetragensExtras) {
      row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
      row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
    }
    row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
    row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center' } as any);
    bodyEspecie.push(row);
  });

  // Tabela por Bitola
  const headerBitola = [
    { text: 'Espécie', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
    { text: 'Bitola (cm)', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
  ];
  if (exibirMetragensExtras) {
    headerBitola.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerBitola.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  }
  headerBitola.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  headerBitola.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

  const bodyBitola: Record<string, unknown>[][] = [ headerBitola ];

  resumos.porBitola.forEach(item => {
    const row = [
      { text: item.especie, alignment: 'left' },
      { text: formatarBitola(item.espessura, item.largura, ' x '), bold: true, alignment: 'center' }
    ];
    if (exibirMetragensExtras) {
      row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
      row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
    }
    row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
    row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center' } as any);
    bodyBitola.push(row);
  });

  // Tabela por Largura
  const headerLargura = [
    { text: 'Espécie', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
    { text: 'Largura (cm)', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
  ];
  if (exibirMetragensExtras) {
    headerLargura.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerLargura.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  }
  headerLargura.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  headerLargura.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

  const bodyLargura: Record<string, unknown>[][] = [ headerLargura ];

  resumos.porLargura.forEach(item => {
    const row = [
      { text: item.especie, alignment: 'left' },
      { text: `${formatarDimensao(item.largura)} cm`, bold: true, alignment: 'center' }
    ];
    if (exibirMetragensExtras) {
      row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
      row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
    }
    row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
    row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center' } as any);
    bodyLargura.push(row);
  });

  content.push({
    text: 'Consolidado por Espécie',
    fontSize: 12,
    bold: true,
    color: '#374151',
    margin: [0, 10, 0, 5]
  });

  content.push({
    table: {
      headerRows: 1,
      widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto'],
      body: bodyEspecie
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 20]
  });

  if (resumos.porEspessura && resumos.porEspessura.length > 1) {
    const headerEspessura = [
      { text: 'Espessura', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
    ];
    if (exibirMetragensExtras) {
      headerEspessura.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
      headerEspessura.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    }
    headerEspessura.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerEspessura.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

    const bodyEspessura: Record<string, unknown>[][] = [ headerEspessura ];

    resumos.porEspessura.forEach(item => {
      const row = [
        { text: `Espessura ${formatarDimensao(item.espessura)} cm`, bold: true, alignment: 'left' }
      ];
      if (exibirMetragensExtras) {
        row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
        row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
      }
      row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
      row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center' } as any);
      bodyEspessura.push(row);
    });

    content.push({
      text: 'Consolidado por Espessura',
      fontSize: 12,
      bold: true,
      color: '#374151',
      margin: [0, 10, 0, 5]
    });

    content.push({
      table: {
        headerRows: 1,
        widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto'],
        body: bodyEspessura
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 20]
    });
  }

  const percentLonga = resumos.totalVolumeGeral > 0 ? (resumos.totalMadeiraLongaM3 / resumos.totalVolumeGeral) * 100 : 0;
  const percentShort = resumos.totalVolumeGeral > 0 ? (resumos.totalShortM3 / resumos.totalVolumeGeral) * 100 : 0;
  const percentAbaixo6 = resumos.totalVolumeGeral > 0 ? (resumos.totalAbaixo6M3 / resumos.totalVolumeGeral) * 100 : 0;
  const percent7 = resumos.totalVolumeGeral > 0 ? (resumos.total7M3 / resumos.totalVolumeGeral) * 100 : 0;
  const percentAcima8 = resumos.totalVolumeGeral > 0 ? (resumos.totalAcima8M3 / resumos.totalVolumeGeral) * 100 : 0;

  const bodyCategoria: Record<string, unknown>[][] = [
    [
      { text: 'Categoria de Comprimento', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
      { text: 'Volume M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
      { text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
    ]
  ];

  if (romaneio.tipo_romaneio === 'pes') {
    bodyCategoria.push(
      [
        { text: '6 PÉS E ABAIXO', bold: true, alignment: 'left' },
        { text: resumos.totalAbaixo6M3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#b91c1c', fillColor: '#fef2f2' },
        { text: `${percentAbaixo6.toFixed(1)}%`, alignment: 'center' }
      ],
      [
        { text: '7 PÉS', bold: true, alignment: 'left' },
        { text: resumos.total7M3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#d97706', fillColor: '#fffbeb' },
        { text: `${percent7.toFixed(1)}%`, alignment: 'center' }
      ],
      [
        { text: '8 PÉS E ACIMA', bold: true, alignment: 'left' },
        { text: resumos.totalAcima8M3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' },
        { text: `${percentAcima8.toFixed(1)}%`, alignment: 'center' }
      ]
    );
  } else {
    bodyCategoria.push(
      [
        { text: 'MADEIRA LONGA (>= 2,00 m)', bold: true, alignment: 'left' },
        { text: resumos.totalMadeiraLongaM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' },
        { text: `${percentLonga.toFixed(1)}%`, alignment: 'center' }
      ],
      [
        { text: 'SHORT (<= 1,90 m)', bold: true, alignment: 'left' },
        { text: resumos.totalShortM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#b91c1c', fillColor: '#fef2f2' },
        { text: `${percentShort.toFixed(1)}%`, alignment: 'center' }
      ]
    );
  }

  content.push({
    text: 'Consolidado por Categoria de Comprimento',
    fontSize: 12,
    bold: true,
    color: '#374151',
    margin: [0, 10, 0, 5]
  });

  content.push({
    table: {
      headerRows: 1,
      widths: ['*', 'auto', 'auto'],
      body: bodyCategoria
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 20]
  });

  if (romaneio.tipo_romaneio === 'padrao') {
    content.push({
      text: 'Consolidado por Bitola (Seção)',
      fontSize: 12,
      bold: true,
      color: '#374151',
      margin: [0, 10, 0, 5]
    });

    content.push({
      table: {
        headerRows: 1,
        widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto', 'auto'],
        body: bodyBitola
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 20]
    });
  } else if (romaneio.tipo_romaneio === 'pes') {
    content.push({
      text: 'Consolidado por Largura',
      fontSize: 12,
      bold: true,
      color: '#374151',
      margin: [0, 10, 0, 5]
    });

    content.push({
      table: {
        headerRows: 1,
        widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto', 'auto'],
        body: bodyLargura
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 20]
    });
  }

  // Assinaturas
  content.push({
    margin: [0, 60, 0, 0],
    columns: [
      {
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 1 }] },
          { text: 'Assinatura da Empresa', alignment: 'center', marginTop: 5, fontSize: 10 }
        ],
        alignment: 'center'
      },
      {
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 1 }] },
          { text: 'Assinatura do Motorista/Cliente', alignment: 'center', marginTop: 5, fontSize: 10 }
        ],
        alignment: 'center'
      }
    ]
  });

  const docDefinition: any = {
    pageSize: 'A4',
    pageMargins: [40, 40, 40, 40],
    content,
    defaultStyle: {
      font: 'Roboto',
      fontSize: 10,
      color: '#374151'
    }
  };

  return pdfMake.createPdf(docDefinition);
};


export const gerarPdfResumoConsolidado = (romaneio: any, pacotes: any[]) => {
  const content: Record<string, unknown>[] = [];
  const exibirMetragensExtras = useConfigStore.getState().exibirMetragensExtras;

  const totalMlCalculado = pacotes.reduce((acc, p) => acc + (Number(p.total_ml) || 0), 0);
  const totalM2Calculado = pacotes.reduce((acc, p) => acc + (Number(p.total_m2) || 0), 0);
  const totalM3Calculado = pacotes.reduce((acc, p) => acc + (Number(p.total_m3) || 0), 0);
  const totalPecasGeral = pacotes.reduce((acc, p) => {
    return acc + (p.itens?.reduce((itAcc: number, it: any) => itAcc + (Number(it.quantidade) || 0), 0) || 0);
  }, 0);

  const temEspecieNosPacotes = pacotes.some(p => p.especie);
  const especiesDistintas = temEspecieNosPacotes
    ? Array.from(new Set(pacotes.map(p => p.especie).filter(Boolean))).join(', ')
    : (romaneio.especie || 'Sem espécie');

  const resumos = calcularResumosConsolidados(pacotes, romaneio.tipo_romaneio);

  const tipoNome =
    romaneio.tipo_romaneio === 'pes'
      ? 'Ipê / Exportação (Pés)'
      : romaneio.tipo_romaneio === 'aberta'
      ? 'Bica Corrida (Largura Aberta)'
      : 'Padrão (Larguras Fixas)';

  // Cabeçalho Principal
  content.push({
    columns: [
      {
        stack: [
          { text: 'MT PRO MADEIRAS', fontSize: 18, bold: true, color: '#059669' },
          { text: 'RESUMO CONSOLIDADO DO ROMANEIO', fontSize: 11, bold: true, color: '#374151', margin: [0, 2, 0, 0] }
        ]
      },
      {
        stack: [
          { text: `Romaneio Nº: ${romaneio.id.toString().padStart(5, '0')}`, fontSize: 14, bold: true, alignment: 'right', color: '#1f2937' },
          { text: `Tipo: ${tipoNome}`, fontSize: 9, bold: true, alignment: 'right', color: '#6b7280', margin: [0, 2, 0, 0] }
        ]
      }
    ]
  });

  content.push({
    canvas: [{ type: 'line', x1: 0, y1: 6, x2: 515, y2: 6, lineWidth: 1.5, lineColor: '#059669' }],
    margin: [0, 0, 0, 10]
  });

  // Dados Gerais
  content.push({
    table: {
      widths: ['*', '*', '*'],
      body: [
        [
          { text: 'Cliente', bold: true, fontSize: 9, color: '#6b7280', border: [false, false, false, false] },
          { text: 'Espécie(s)', bold: true, fontSize: 9, color: '#6b7280', border: [false, false, false, false] },
          { text: 'Data', bold: true, fontSize: 9, color: '#6b7280', border: [false, false, false, false] }
        ],
        [
          { text: romaneio.cliente, fontSize: 11, bold: true, border: [false, false, false, false] },
          { text: especiesDistintas, fontSize: 11, bold: true, border: [false, false, false, false] },
          { text: romaneio.data ? romaneio.data.split('T')[0].split('-').reverse().join('/') : '', fontSize: 11, bold: true, border: [false, false, false, false] }
        ]
      ]
    },
    margin: [0, 0, 0, 10],
    layout: {
      defaultBorder: false,
      paddingTop: () => 1,
      paddingBottom: () => 1
    }
  });

  // Caixa de Indicadores / Totais Gerais
  const headerIndicadores = [
    { text: 'TOTAL DE PACOTES', bold: true, fontSize: 8, alignment: 'center', fillColor: '#f8fafc', color: '#64748b' },
    { text: 'TOTAL DE PEÇAS', bold: true, fontSize: 8, alignment: 'center', fillColor: '#f8fafc', color: '#64748b' }
  ];
  if (exibirMetragensExtras) {
    headerIndicadores.push({ text: 'METROS LINEARES (ML)', bold: true, fontSize: 8, alignment: 'center', fillColor: '#f8fafc', color: '#64748b' });
    headerIndicadores.push({ text: 'ÁREA TOTAL (M²)', bold: true, fontSize: 8, alignment: 'center', fillColor: '#f8fafc', color: '#64748b' });
  }
  headerIndicadores.push({ text: 'VOLUME TOTAL (M³)', bold: true, fontSize: 8, alignment: 'center', fillColor: '#ecfdf5', color: '#047857' });

  const rowIndicadores = [
    { text: `${pacotes.length} pct`, fontSize: 12, bold: true, alignment: 'center', fillColor: '#f8fafc' },
    { text: `${totalPecasGeral} un`, fontSize: 12, bold: true, alignment: 'center', fillColor: '#f8fafc' }
  ];
  if (exibirMetragensExtras) {
    rowIndicadores.push({ text: totalMlCalculado.toFixed(2).replace('.', ','), fontSize: 12, bold: true, alignment: 'center', fillColor: '#f8fafc' } as any);
    rowIndicadores.push({ text: totalM2Calculado.toFixed(2).replace('.', ','), fontSize: 12, bold: true, alignment: 'center', fillColor: '#f8fafc' } as any);
  }
  rowIndicadores.push({ text: totalM3Calculado.toFixed(3).replace('.', ','), fontSize: 13, bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);

  content.push({
    table: {
      widths: exibirMetragensExtras ? ['*', '*', '*', '*', '*'] : ['*', '*', '*'],
      body: [
        headerIndicadores,
        rowIndicadores
      ]
    },
    margin: [0, 0, 0, 15],
    layout: {
      hLineWidth: () => 1,
      vLineWidth: () => 1,
      hLineColor: () => '#e2e8f0',
      vLineColor: () => '#e2e8f0'
    }
  });

  // Tabela por Espécie
  const headerEspecie = [
    { text: 'Espécie', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
    { text: 'Peças', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
  ];
  if (exibirMetragensExtras) {
    headerEspecie.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerEspecie.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  }
  headerEspecie.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  headerEspecie.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

  const bodyEspecie: Record<string, unknown>[][] = [ headerEspecie ];

  resumos.porEspecie.forEach(item => {
    const row = [
      { text: item.especie, bold: true, alignment: 'left' },
      { text: item.totalPecas.toString(), alignment: 'center' }
    ];
    if (exibirMetragensExtras) {
      row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
      row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
    }
    row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
    row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center', bold: true } as any);
    bodyEspecie.push(row);
  });

  let itemNum = 1;

  content.push({
    text: `${itemNum++}. Consolidado por Espécie`,
    fontSize: 11,
    bold: true,
    color: '#1f2937',
    margin: [0, 5, 0, 4]
  });

  content.push({
    table: {
      headerRows: 1,
      widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto', 'auto'],
      body: bodyEspecie
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 14]
  });

  // Tabela por Espessura (quando houver mais de uma espessura)
  if (resumos.porEspessura && resumos.porEspessura.length > 1) {
    const headerEspessura = [
      { text: 'Espessura', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
      { text: 'Peças', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
    ];
    if (exibirMetragensExtras) {
      headerEspessura.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
      headerEspessura.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    }
    headerEspessura.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerEspessura.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

    const bodyEspessura: Record<string, unknown>[][] = [ headerEspessura ];

    resumos.porEspessura.forEach(item => {
      const row = [
        { text: `Espessura ${formatarDimensao(item.espessura)} cm`, bold: true, alignment: 'left' },
        { text: item.totalPecas.toString(), alignment: 'center' }
      ];
      if (exibirMetragensExtras) {
        row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
        row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
      }
      row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
      row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center', bold: true } as any);
      bodyEspessura.push(row);
    });

    content.push({
      text: `${itemNum++}. Consolidado por Espessura`,
      fontSize: 11,
      bold: true,
      color: '#1f2937',
      margin: [0, 5, 0, 4]
    });

    content.push({
      table: {
        headerRows: 1,
        widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto', 'auto'],
        body: bodyEspessura
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 14]
    });
  }

  // Tabela por Categoria de Comprimento
  const percentLonga = resumos.totalVolumeGeral > 0 ? (resumos.totalMadeiraLongaM3 / resumos.totalVolumeGeral) * 100 : 0;
  const percentShort = resumos.totalVolumeGeral > 0 ? (resumos.totalShortM3 / resumos.totalVolumeGeral) * 100 : 0;
  const percentAbaixo6 = resumos.totalVolumeGeral > 0 ? (resumos.totalAbaixo6M3 / resumos.totalVolumeGeral) * 100 : 0;
  const percent7 = resumos.totalVolumeGeral > 0 ? (resumos.total7M3 / resumos.totalVolumeGeral) * 100 : 0;
  const percentAcima8 = resumos.totalVolumeGeral > 0 ? (resumos.totalAcima8M3 / resumos.totalVolumeGeral) * 100 : 0;

  const bodyCategoria: Record<string, unknown>[][] = [
    [
      { text: 'Categoria de Comprimento', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
      { text: 'Volume M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
      { text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
    ]
  ];

  if (romaneio.tipo_romaneio === 'pes') {
    bodyCategoria.push(
      [
        { text: '6 PÉS E ABAIXO', bold: true, alignment: 'left' },
        { text: resumos.totalAbaixo6M3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#b91c1c', fillColor: '#fef2f2' },
        { text: `${percentAbaixo6.toFixed(1)}%`, alignment: 'center', bold: true }
      ],
      [
        { text: '7 PÉS', bold: true, alignment: 'left' },
        { text: resumos.total7M3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#d97706', fillColor: '#fffbeb' },
        { text: `${percent7.toFixed(1)}%`, alignment: 'center', bold: true }
      ],
      [
        { text: '8 PÉS E ACIMA', bold: true, alignment: 'left' },
        { text: resumos.totalAcima8M3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' },
        { text: `${percentAcima8.toFixed(1)}%`, alignment: 'center', bold: true }
      ]
    );
  } else {
    bodyCategoria.push(
      [
        { text: 'MADEIRA LONGA (>= 2,00 m)', bold: true, alignment: 'left' },
        { text: resumos.totalMadeiraLongaM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' },
        { text: `${percentLonga.toFixed(1)}%`, alignment: 'center', bold: true }
      ],
      [
        { text: 'SHORT (<= 1,90 m)', bold: true, alignment: 'left' },
        { text: resumos.totalShortM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#b91c1c', fillColor: '#fef2f2' },
        { text: `${percentShort.toFixed(1)}%`, alignment: 'center', bold: true }
      ]
    );
  }

  content.push({
    text: `${itemNum++}. Consolidado por Categoria de Comprimento`,
    fontSize: 11,
    bold: true,
    color: '#1f2937',
    margin: [0, 5, 0, 4]
  });

  content.push({
    table: {
      headerRows: 1,
      widths: ['*', 'auto', 'auto'],
      body: bodyCategoria
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 14]
  });

  // Tabela por Bitola ou Largura
  if (romaneio.tipo_romaneio === 'padrao' || romaneio.tipo_romaneio === 'aberta') {
    const headerBitola = [
      { text: 'Espécie', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
      { text: 'Bitola (cm)', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
      { text: 'Peças', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
    ];
    if (exibirMetragensExtras) {
      headerBitola.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
      headerBitola.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    }
    headerBitola.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerBitola.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

    const bodyBitola: Record<string, unknown>[][] = [ headerBitola ];

    resumos.porBitola.forEach(item => {
      const row = [
        { text: item.especie, alignment: 'left' },
        { text: formatarBitola(item.espessura, item.largura, ' x '), bold: true, alignment: 'center' },
        { text: item.totalPecas.toString(), alignment: 'center' }
      ];
      if (exibirMetragensExtras) {
        row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
        row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
      }
      row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
      row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center', bold: true } as any);
      bodyBitola.push(row);
    });

    content.push({
      text: `${itemNum++}. Consolidado por Bitola (Seção)`,
      fontSize: 11,
      bold: true,
      color: '#1f2937',
      margin: [0, 5, 0, 4]
    });

    content.push({
      table: {
        headerRows: 1,
        widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto', 'auto', 'auto'],
        body: bodyBitola
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 14]
    });
  } else if (romaneio.tipo_romaneio === 'pes') {
    const headerLargura = [
      { text: 'Espécie', bold: true, fillColor: '#f3f4f6', alignment: 'center' },
      { text: 'Largura (cm)', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
    ];
    if (exibirMetragensExtras) {
      headerLargura.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
      headerLargura.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    }
    headerLargura.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerLargura.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

    const bodyLargura: Record<string, unknown>[][] = [ headerLargura ];

    resumos.porLargura.forEach(item => {
      const row = [
        { text: item.especie, alignment: 'left' },
        { text: `${formatarDimensao(item.largura)} cm`, bold: true, alignment: 'center' }
      ];
      if (exibirMetragensExtras) {
        row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
        row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
      }
      row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
      row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center', bold: true } as any);
      bodyLargura.push(row);
    });

    content.push({
      text: `${itemNum++}. Consolidado por Largura`,
      fontSize: 11,
      bold: true,
      color: '#1f2937',
      margin: [0, 5, 0, 4]
    });

    content.push({
      table: {
        headerRows: 1,
        widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto', 'auto'],
        body: bodyLargura
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 14]
    });
  }

  // Assinaturas
  content.push({
    margin: [0, 35, 0, 0],
    columns: [
      {
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 1 }] },
          { text: 'Assinatura da Empresa', alignment: 'center', marginTop: 5, fontSize: 9 }
        ],
        alignment: 'center'
      },
      {
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 1 }] },
          { text: 'Assinatura do Motorista/Cliente', alignment: 'center', marginTop: 5, fontSize: 9 }
        ],
        alignment: 'center'
      }
    ]
  });

  const docDefinition: any = {
    pageSize: 'A4',
    pageMargins: [40, 35, 40, 35],
    content,
    defaultStyle: {
      font: 'Roboto',
      fontSize: 9,
      color: '#374151'
    }
  };

  return pdfMake.createPdf(docDefinition);
};

/**
 * Gera PDF exclusivo do Resumo Detalhado agrupado por Bitola e Comprimento (Dimensões).
 */
export const gerarPdfResumoDetalhadoBitola = (romaneio: any, pacotes: any[]) => {
  const content: Record<string, unknown>[] = [];
  const exibirMetragensExtras = useConfigStore.getState().exibirMetragensExtras;

  const totalMlCalculado = pacotes.reduce((acc, p) => acc + (Number(p.total_ml) || 0), 0);
  const totalM2Calculado = pacotes.reduce((acc, p) => acc + (Number(p.total_m2) || 0), 0);
  const totalM3Calculado = pacotes.reduce((acc, p) => acc + (Number(p.total_m3) || 0), 0);
  const totalPecasGeral = pacotes.reduce((acc, p) => {
    return acc + (p.itens?.reduce((itAcc: number, it: any) => itAcc + (Number(it.quantidade) || 0), 0) || 0);
  }, 0);

  const temEspecieNosPacotes = pacotes.some(p => p.especie);
  const especiesDistintas = temEspecieNosPacotes
    ? Array.from(new Set(pacotes.map(p => p.especie).filter(Boolean))).join(', ')
    : (romaneio.especie || 'Sem espécie');

  const resumos = calcularResumosConsolidados(pacotes, romaneio.tipo_romaneio);
  const unidadeComp = romaneio.tipo_romaneio === 'pes' ? '\'' : ' m';

  const tipoNome =
    romaneio.tipo_romaneio === 'pes'
      ? 'Ipê / Exportação (Pés)'
      : romaneio.tipo_romaneio === 'aberta'
      ? 'Bica Corrida (Largura Aberta)'
      : 'Padrão (Larguras Fixas)';

  // Cabeçalho Principal
  content.push({
    columns: [
      {
        stack: [
          { text: 'MT PRO MADEIRAS', fontSize: 18, bold: true, color: '#059669' },
          { text: 'RESUMO DETALHADO POR BITOLA E COMPRIMENTO', fontSize: 11, bold: true, color: '#374151', margin: [0, 2, 0, 0] }
        ]
      },
      {
        stack: [
          { text: `Romaneio Nº: ${romaneio.id.toString().padStart(5, '0')}`, fontSize: 14, bold: true, alignment: 'right', color: '#1f2937' },
          { text: `Tipo: ${tipoNome}`, fontSize: 9, bold: true, alignment: 'right', color: '#6b7280', margin: [0, 2, 0, 0] }
        ]
      }
    ]
  });

  content.push({
    canvas: [{ type: 'line', x1: 0, y1: 6, x2: 515, y2: 6, lineWidth: 1.5, lineColor: '#059669' }],
    margin: [0, 0, 0, 10]
  });

  // Dados Gerais
  content.push({
    table: {
      widths: ['*', '*', '*'],
      body: [
        [
          { text: 'Cliente', bold: true, fontSize: 9, color: '#6b7280', border: [false, false, false, false] },
          { text: 'Espécie(s)', bold: true, fontSize: 9, color: '#6b7280', border: [false, false, false, false] },
          { text: 'Data', bold: true, fontSize: 9, color: '#6b7280', border: [false, false, false, false] }
        ],
        [
          { text: romaneio.cliente, fontSize: 11, bold: true, border: [false, false, false, false] },
          { text: especiesDistintas, fontSize: 11, bold: true, border: [false, false, false, false] },
          { text: romaneio.data ? romaneio.data.split('T')[0].split('-').reverse().join('/') : '', fontSize: 11, bold: true, border: [false, false, false, false] }
        ]
      ]
    },
    margin: [0, 0, 0, 10],
    layout: {
      defaultBorder: false,
      paddingTop: () => 1,
      paddingBottom: () => 1
    }
  });

  // Caixa de Indicadores / Totais Gerais
  const headerIndicadores = [
    { text: 'TOTAL DE PACOTES', bold: true, fontSize: 8, alignment: 'center', fillColor: '#f8fafc', color: '#64748b' },
    { text: 'TOTAL DE PEÇAS', bold: true, fontSize: 8, alignment: 'center', fillColor: '#f8fafc', color: '#64748b' }
  ];
  if (exibirMetragensExtras) {
    headerIndicadores.push({ text: 'METROS LINEARES (ML)', bold: true, fontSize: 8, alignment: 'center', fillColor: '#f8fafc', color: '#64748b' });
    headerIndicadores.push({ text: 'ÁREA TOTAL (M²)', bold: true, fontSize: 8, alignment: 'center', fillColor: '#f8fafc', color: '#64748b' });
  }
  headerIndicadores.push({ text: 'VOLUME TOTAL (M³)', bold: true, fontSize: 8, alignment: 'center', fillColor: '#ecfdf5', color: '#047857' });

  const rowIndicadores = [
    { text: `${pacotes.length} pct`, fontSize: 12, bold: true, alignment: 'center', fillColor: '#f8fafc' },
    { text: `${totalPecasGeral} un`, fontSize: 12, bold: true, alignment: 'center', fillColor: '#f8fafc' }
  ];
  if (exibirMetragensExtras) {
    rowIndicadores.push({ text: totalMlCalculado.toFixed(2).replace('.', ','), fontSize: 12, bold: true, alignment: 'center', fillColor: '#f8fafc' } as any);
    rowIndicadores.push({ text: totalM2Calculado.toFixed(2).replace('.', ','), fontSize: 12, bold: true, alignment: 'center', fillColor: '#f8fafc' } as any);
  }
  rowIndicadores.push({ text: totalM3Calculado.toFixed(3).replace('.', ','), fontSize: 13, bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);

  content.push({
    table: {
      widths: exibirMetragensExtras ? ['*', '*', '*', '*', '*'] : ['*', '*', '*'],
      body: [
        headerIndicadores,
        rowIndicadores
      ]
    },
    margin: [0, 0, 0, 15],
    layout: {
      hLineWidth: () => 1,
      vLineWidth: () => 1,
      hLineColor: () => '#e2e8f0',
      vLineColor: () => '#e2e8f0'
    }
  });

  // Tabela Detalhada por Bitola e Comprimento
  const headerDetalhada = [
    { text: 'Espécie', bold: true, fillColor: '#f3f4f6', alignment: 'left' },
    { text: `Dimensões (Esp × Larg × Comp)`, bold: true, fillColor: '#f3f4f6', alignment: 'center' },
    { text: 'Peças', bold: true, fillColor: '#f3f4f6', alignment: 'center' }
  ];
  if (exibirMetragensExtras) {
    headerDetalhada.push({ text: 'Total ML', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
    headerDetalhada.push({ text: 'Total M²', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  }
  headerDetalhada.push({ text: 'Total M³', bold: true, fillColor: '#f3f4f6', alignment: 'center' });
  headerDetalhada.push({ text: '% Vol', bold: true, fillColor: '#f3f4f6', alignment: 'center' });

  const bodyDetalhada: Record<string, unknown>[][] = [ headerDetalhada ];

  resumos.porBitolaComprimento.forEach(item => {
    const compFormatado = Number(item.comprimento).toFixed(2).replace('.', ',');
    const dimText = `${formatarDimensao(item.espessura)} × ${formatarDimensao(item.largura)} × ${compFormatado}${unidadeComp}`;

    const row = [
      { text: item.especie, alignment: 'left', bold: true },
      { text: dimText, alignment: 'center', bold: true, color: '#1e293b' },
      { text: item.totalPecas.toString(), alignment: 'center', bold: true }
    ];
    if (exibirMetragensExtras) {
      row.push({ text: item.totalMl.toFixed(2).replace('.', ','), alignment: 'center' } as any);
      row.push({ text: (item.totalM2 || 0).toFixed(2).replace('.', ','), alignment: 'center' } as any);
    }
    row.push({ text: item.totalM3.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#ecfdf5' } as any);
    row.push({ text: `${item.percentual.toFixed(1)}%`, alignment: 'center', bold: true } as any);
    bodyDetalhada.push(row);
  });

  // Linha de Total Geral no Rodapé da Tabela
  const rowTotalGeral = [
    { text: 'TOTAL GERAL', bold: true, alignment: 'left', fillColor: '#f1f5f9' },
    { text: `${resumos.porBitolaComprimento.length} combinações`, bold: true, alignment: 'center', fillColor: '#f1f5f9', color: '#64748b' },
    { text: totalPecasGeral.toString(), bold: true, alignment: 'center', fillColor: '#f1f5f9' }
  ];
  if (exibirMetragensExtras) {
    rowTotalGeral.push({ text: totalMlCalculado.toFixed(2).replace('.', ','), bold: true, alignment: 'center', fillColor: '#f1f5f9' } as any);
    rowTotalGeral.push({ text: totalM2Calculado.toFixed(2).replace('.', ','), bold: true, alignment: 'center', fillColor: '#f1f5f9' } as any);
  }
  rowTotalGeral.push({ text: totalM3Calculado.toFixed(3).replace('.', ','), bold: true, alignment: 'center', color: '#047857', fillColor: '#d1fae5' } as any);
  rowTotalGeral.push({ text: '100,0%', bold: true, alignment: 'center', fillColor: '#f1f5f9' } as any);
  
  bodyDetalhada.push(rowTotalGeral);

  content.push({
    text: 'Tabela de Resumo Agrupado (Bitola × Comprimento)',
    fontSize: 11,
    bold: true,
    color: '#1f2937',
    margin: [0, 5, 0, 4]
  });

  content.push({
    table: {
      headerRows: 1,
      widths: exibirMetragensExtras ? ['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'] : ['*', 'auto', 'auto', 'auto', 'auto'],
      body: bodyDetalhada
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 15]
  });

  // Assinaturas
  content.push({
    margin: [0, 35, 0, 0],
    columns: [
      {
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 1 }] },
          { text: 'Assinatura da Empresa', alignment: 'center', marginTop: 5, fontSize: 9 }
        ],
        alignment: 'center'
      },
      {
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 1 }] },
          { text: 'Assinatura do Motorista/Cliente', alignment: 'center', marginTop: 5, fontSize: 9 }
        ],
        alignment: 'center'
      }
    ]
  });

  const docDefinition: any = {
    pageSize: 'A4',
    pageMargins: [40, 35, 40, 35],
    content,
    defaultStyle: {
      font: 'Roboto',
      fontSize: 9,
      color: '#374151'
    }
  };

  return pdfMake.createPdf(docDefinition);
};

/**
 * Gera PDF no Modelo Planilha Matricial (baseado no layout clássico do Excel em Paisagem),
 * com colunas por Bitola, linhas por Pacote/Comprimento e Quadro de Resumo na última página.
 */
export const gerarPdfModeloPlanilha = (romaneio: any, pacotes: any[]) => {
  const tipoRomaneio = romaneio.tipo_romaneio || 'padrao';
  const temEspecieNosPacotes = pacotes.some(p => p.especie);
  const especiesDistintas = temEspecieNosPacotes
    ? Array.from(new Set(pacotes.map(p => p.especie).filter(Boolean))).join(', ')
    : (romaneio.especie || 'Sem espécie');

  // 1. Expandir todos os itens em entradas atômicas (espessura, largura, comprimento, quantidade, m3, ml)
  interface BitolaInfo {
    key: string;
    esp: number;
    larg: number;
    totalM3: number;
    totalMl: number;
    totalPecas: number;
  }

  interface LinhaMatriz {
    pctNum: string;
    pctLabel: string;
    comprimento: number;
    rowM3: number;
    qtdPorBitola: Map<string, number>;
    m3PorBitola: Map<string, number>;
    mlPorBitola: Map<string, number>;
  }

  const bitolasMap = new Map<string, BitolaInfo>();
  const linhasMatriz: LinhaMatriz[] = [];

  let totalGeralM3 = 0;
  let totalGeralMl = 0;

  const registrarEntrada = (
    esp: number,
    larg: number,
    comp: number,
    qtd: number,
    m3: number,
    ml: number,
    compMap: Map<number, {
      rowM3: number;
      qtdPorBitola: Map<string, number>;
      m3PorBitola: Map<string, number>;
      mlPorBitola: Map<string, number>;
    }>
  ) => {
    if (esp <= 0 || larg <= 0 || comp <= 0 || qtd <= 0) return;

    const bKey = `${esp}_${larg}`;
    let bInfo = bitolasMap.get(bKey);
    if (!bInfo) {
      bInfo = { key: bKey, esp, larg, totalM3: 0, totalMl: 0, totalPecas: 0 };
      bitolasMap.set(bKey, bInfo);
    }
    bInfo.totalM3 += m3;
    bInfo.totalMl += ml;
    bInfo.totalPecas += qtd;

    totalGeralM3 += m3;
    totalGeralMl += ml;

    let compEntry = compMap.get(comp);
    if (!compEntry) {
      compEntry = {
        rowM3: 0,
        qtdPorBitola: new Map<string, number>(),
        m3PorBitola: new Map<string, number>(),
        mlPorBitola: new Map<string, number>()
      };
      compMap.set(comp, compEntry);
    }
    compEntry.rowM3 += m3;
    compEntry.qtdPorBitola.set(bKey, (compEntry.qtdPorBitola.get(bKey) || 0) + qtd);
    compEntry.m3PorBitola.set(bKey, (compEntry.m3PorBitola.get(bKey) || 0) + m3);
    compEntry.mlPorBitola.set(bKey, (compEntry.mlPorBitola.get(bKey) || 0) + ml);
  };

  const pacotesOrdenados = [...pacotes].sort((a, b) => (Number(a.numero_pacote) || 0) - (Number(b.numero_pacote) || 0));

  pacotesOrdenados.forEach((pacote, pIdx) => {
    const compMap = new Map<number, {
      rowM3: number;
      qtdPorBitola: Map<string, number>;
      m3PorBitola: Map<string, number>;
      mlPorBitola: Map<string, number>;
    }>();
    const { normais, abertos } = processarItensPacote(pacote.itens || [], tipoRomaneio);

    normais.forEach((item: any) => {
      const esp = Number(item.espessura) || 0;
      const larg = Number(item.largura) || 0;
      const comp = Number(item.comprimento) || 0;
      const qtd = Number(item.quantidade) || 0;
      const m3 = Number(item.volume_m3) || calcularVolumeM3(esp, larg, comp, qtd, tipoRomaneio);
      const ml = Number(item.volume_ml) || calcularMetrosLineares(comp, qtd, tipoRomaneio);
      registrarEntrada(esp, larg, comp, qtd, m3, ml, compMap);
    });

    abertos.forEach((grupo) => {
      const esp = Number(grupo.espessura) || 0;
      const comp = Number(grupo.comprimento) || 0;
      (grupo.larguras || []).forEach((larg) => {
        const l = Number(larg) || 0;
        const m3 = calcularVolumeM3(esp, l, comp, 1, tipoRomaneio);
        const ml = calcularMetrosLineares(comp, 1, tipoRomaneio);
        registrarEntrada(esp, l, comp, 1, m3, ml, compMap);
      });
    });

    // Ordenar comprimentos do pacote (maior para menor, como na planilha modelo)
    const compsOrdenados = Array.from(compMap.keys()).sort((a, b) => b - a);
    const pctNum = String(pacote.numero_pacote ?? pIdx + 1);

    compsOrdenados.forEach((comp, cIdx) => {
      const entry = compMap.get(comp)!;
      linhasMatriz.push({
        pctNum,
        pctLabel: cIdx === 0 ? pctNum : '"',
        comprimento: comp,
        rowM3: entry.rowM3,
        qtdPorBitola: entry.qtdPorBitola,
        m3PorBitola: entry.m3PorBitola,
        mlPorBitola: entry.mlPorBitola
      });
    });
  });

  // Ordenar bitolas por espessura e depois por largura
  const todasBitolas = Array.from(bitolasMap.values()).sort((a, b) => {
    if (a.esp !== b.esp) return a.esp - b.esp;
    return a.larg - b.larg;
  });

  const formatNumBr = (val: number, dec: number) => val.toFixed(dec).replace('.', ',');
  const formatComp = (val: number) => {
    const str = Number(val || 0).toFixed(2).replace('.', ',');
    return tipoRomaneio === 'pes' ? `${str}'` : str;
  };
  const formatDataBr = (dataStr?: string) => {
    if (!dataStr) return '';
    const parteData = String(dataStr).split('T')[0].trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(parteData)) {
      const [ano, mes, dia] = parteData.split('-');
      return `${dia}/${mes}/${ano}`;
    }
    return dataStr;
  };

  const content: any[] = [];

  // Cabeçalho estilo planilha
  const buildHeaderBanner = (parteInfo?: string) => ({
    table: {
      widths: [65, '*', 85, 95],
      body: [
        [
          { text: 'CLIENTE:', bold: true, fontSize: 8.5, fillColor: '#f1f5f9', color: '#1e293b', margin: [4, 4, 4, 4] },
          { text: (romaneio.cliente || 'CONSUMIDOR').toUpperCase(), bold: true, fontSize: 9.5, color: '#0f172a', margin: [4, 4, 4, 4] },
          {
            text: `ROMANEIO MADEIRA SERRADA${parteInfo ? ` (${parteInfo})` : ''}`,
            bold: true,
            fontSize: 11,
            alignment: 'center',
            color: '#065f46',
            fillColor: '#ecfdf5',
            rowSpan: 2,
            colSpan: 1,
            margin: [4, 10, 4, 4]
          },
          {
            stack: [
              { text: `ROMANEIO Nº ${romaneio.id.toString().padStart(5, '0')}`, bold: true, fontSize: 8.5, color: '#065f46', alignment: 'right' },
              { text: `DATA: ${formatDataBr(romaneio.data)}`, bold: true, fontSize: 8.5, color: '#334155', alignment: 'right', margin: [0, 2, 0, 0] }
            ],
            rowSpan: 2,
            fillColor: '#f8fafc',
            margin: [4, 4, 4, 4]
          }
        ],
        [
          { text: 'ESPÉCIE:', bold: true, fontSize: 8.5, fillColor: '#f1f5f9', color: '#1e293b', margin: [4, 4, 4, 4] },
          { text: especiesDistintas.toUpperCase(), bold: true, fontSize: 9, color: '#0f172a', margin: [4, 4, 4, 4] },
          {},
          {}
        ]
      ]
    },
    layout: {
      hLineWidth: () => 0.75,
      vLineWidth: () => 0.75,
      hLineColor: () => '#94a3b8',
      vLineColor: () => '#94a3b8'
    },
    margin: [0, 0, 0, 6]
  });

  // Dividir bitolas em blocos de até 14 colunas e linhas em páginas de até 26 linhas para A4 Paisagem,
  // garantindo que cada folha exiba nos totais por largura/TOTAIS apenas o somatório da própria folha.
  const MAX_COLS_PER_PAGE = 14;
  const MAX_ROWS_PER_PAGE = 26;

  const chunks: BitolaInfo[][] = [];
  if (todasBitolas.length === 0) {
    chunks.push([]);
  } else {
    for (let i = 0; i < todasBitolas.length; i += MAX_COLS_PER_PAGE) {
      chunks.push(todasBitolas.slice(i, i + MAX_COLS_PER_PAGE));
    }
  }

  const rowPages: LinhaMatriz[][] = [];
  if (linhasMatriz.length === 0) {
    rowPages.push([]);
  } else {
    for (let i = 0; i < linhasMatriz.length; i += MAX_ROWS_PER_PAGE) {
      rowPages.push(linhasMatriz.slice(i, i + MAX_ROWS_PER_PAGE));
    }
  }

  const totalFolhasMatriz = rowPages.length * chunks.length;
  let folhaAtual = 0;

  rowPages.forEach((pageRows) => {
    chunks.forEach((chunkBitolas) => {
      if (folhaAtual > 0) {
        content.push({ text: '', pageBreak: 'before' });
      }
      folhaAtual++;

      const parteInfo = totalFolhasMatriz > 1 ? `Folha ${folhaAtual}/${totalFolhasMatriz}` : undefined;
      content.push(buildHeaderBanner(parteInfo));

      const numBitolas = chunkBitolas.length;
      const widths: any[] = [28, 46, ...Array(numBitolas).fill('*'), 56];
      const fontSizeCell = numBitolas > 11 ? 7.5 : 8;

      // Totais exclusivos desta folha (somente das linhas e bitolas exibidas nesta folha)
      const pageM3PorBitola = new Map<string, number>();
      const pageMlPorBitola = new Map<string, number>();
      let pageTotalM3 = 0;
      let pageTotalMl = 0;

      chunkBitolas.forEach((b) => {
        let sumM3 = 0;
        let sumMl = 0;
        pageRows.forEach((r) => {
          sumM3 += r.m3PorBitola.get(b.key) || 0;
          sumMl += r.mlPorBitola.get(b.key) || 0;
        });
        pageM3PorBitola.set(b.key, sumM3);
        pageMlPorBitola.set(b.key, sumMl);
        pageTotalM3 += sumM3;
        pageTotalMl += sumMl;
      });

      const tableBody: any[] = [];

      // Linha 1: LARGURA
      tableBody.push([
        { text: '', fillColor: '#e2e8f0' },
        { text: 'LARGURA', bold: true, fontSize: 7.5, alignment: 'center', fillColor: '#e2e8f0', color: '#0f172a' },
        ...chunkBitolas.map(b => ({
          text: formatarDimensao(b.larg),
          bold: true,
          fontSize: 8.5,
          alignment: 'center',
          fillColor: '#f1f5f9',
          color: '#0f172a'
        })),
        { text: 'TOTAIS', bold: true, fontSize: 8.5, alignment: 'center', rowSpan: 2, fillColor: '#065f46', color: '#ffffff', margin: [0, 6, 0, 0] }
      ]);

      // Linha 2: ESPES.
      tableBody.push([
        { text: '', fillColor: '#e2e8f0' },
        { text: 'ESPES.', bold: true, fontSize: 7.5, alignment: 'center', fillColor: '#e2e8f0', color: '#0f172a' },
        ...chunkBitolas.map(b => ({
          text: formatarDimensao(b.esp),
          bold: true,
          fontSize: 8.5,
          alignment: 'center',
          fillColor: '#f1f5f9',
          color: '#0f172a'
        })),
        {}
      ]);

      // Linha 3: M³ da folha por bitola e Total M³ da folha
      tableBody.push([
        { text: 'PCT', bold: true, fontSize: 8, alignment: 'center', rowSpan: 2, fillColor: '#cbd5e1', color: '#0f172a', margin: [0, 6, 0, 0] },
        { text: 'M³', bold: true, fontSize: 8, alignment: 'center', fillColor: '#d1fae5', color: '#065f46' },
        ...chunkBitolas.map(b => ({
          text: formatNumBr(pageM3PorBitola.get(b.key) || 0, 3),
          bold: true,
          fontSize: fontSizeCell,
          alignment: 'center',
          fillColor: '#ecfdf5',
          color: '#065f46'
        })),
        { text: `${formatNumBr(pageTotalM3, 3)} m³`, bold: true, fontSize: 8.5, alignment: 'right', fillColor: '#d1fae5', color: '#065f46' }
      ]);

      // Linha 4: ML da folha por bitola e Total ML da folha
      tableBody.push([
        {},
        { text: 'ML', bold: true, fontSize: 8, alignment: 'center', fillColor: '#e0f2fe', color: '#0369a1' },
        ...chunkBitolas.map(b => ({
          text: formatNumBr(pageMlPorBitola.get(b.key) || 0, 1),
          bold: true,
          fontSize: fontSizeCell,
          alignment: 'center',
          fillColor: '#f0f9ff',
          color: '#0369a1'
        })),
        { text: `${formatNumBr(pageTotalMl, 1)} ml`, bold: true, fontSize: 8, alignment: 'right', fillColor: '#e0f2fe', color: '#0369a1' }
      ]);

      // Linhas dos pacotes/comprimentos desta folha
      pageRows.forEach((linha, lIdx) => {
        // Se for a primeira linha da folha e era continuação ("), mostra o nº do pacote para referência
        const pctDisplay = lIdx === 0 && linha.pctLabel === '"' ? linha.pctNum : linha.pctLabel;
        const isNewPkg = pctDisplay !== '"';
        const bg = lIdx % 2 === 0 ? '#ffffff' : '#f8fafc';

        const rowM3Sheet = chunkBitolas.reduce(
          (sum, b) => sum + (linha.m3PorBitola.get(b.key) || 0),
          0
        );

        tableBody.push([
          {
            text: pctDisplay,
            bold: isNewPkg,
            fontSize: 8,
            alignment: 'center',
            fillColor: isNewPkg ? '#f1f5f9' : bg,
            color: isNewPkg ? '#0f172a' : '#64748b'
          },
          {
            text: formatComp(linha.comprimento),
            bold: true,
            fontSize: 8,
            alignment: 'center',
            fillColor: '#f8fafc',
            color: '#334155'
          },
          ...chunkBitolas.map(b => {
            const q = linha.qtdPorBitola.get(b.key);
            return {
              text: q && q > 0 ? String(q) : '',
              fontSize: fontSizeCell,
              alignment: 'center',
              fillColor: bg,
              color: '#1e293b'
            };
          }),
          {
            text: formatNumBr(rowM3Sheet, 3),
            bold: true,
            fontSize: 8,
            alignment: 'right',
            fillColor: bg,
            color: '#0f172a'
          }
        ]);
      });

      content.push({
        table: {
          headerRows: 4,
          widths,
          body: tableBody
        },
        layout: {
          hLineWidth: (i: number) => (i === 0 || i === 2 || i === 4 ? 1 : 0.4),
          vLineWidth: (i: number, node: any) => (i === 0 || i === 2 || i === node.table.widths.length - 1 || i === node.table.widths.length ? 1 : 0.4),
          hLineColor: () => '#94a3b8',
          vLineColor: () => '#94a3b8',
          paddingLeft: () => 3,
          paddingRight: () => 3,
          paddingTop: () => 2.5,
          paddingBottom: () => 2.5
        }
      });
    });
  });

  // 2. Última página: Quadro de Resumo por Bitola (Aba 2 da planilha)
  const resumos = calcularResumosConsolidados(pacotes, tipoRomaneio);
  const totalPecasGeral = resumos.porBitola.reduce((acc, b) => acc + b.totalPecas, 0);

  content.push({
    text: '',
    pageBreak: 'before'
  });

  content.push(buildHeaderBanner('RESUMO'));

  content.push({
    text: `RESUMO ${especiesDistintas.toUpperCase()}`,
    fontSize: 13,
    bold: true,
    color: '#065f46',
    margin: [0, 8, 0, 8]
  });

  const resumoBody: any[] = [
    [
      { text: 'BITOLA', bold: true, fontSize: 9, fillColor: '#065f46', color: '#ffffff', margin: [6, 5, 6, 5] },
      { text: 'PEÇAS', bold: true, fontSize: 9, alignment: 'right', fillColor: '#065f46', color: '#ffffff', margin: [6, 5, 6, 5] },
      { text: 'METROS LINEARES (ML)', bold: true, fontSize: 9, alignment: 'right', fillColor: '#065f46', color: '#ffffff', margin: [6, 5, 6, 5] },
      { text: 'VOLUME (M³)', bold: true, fontSize: 9, alignment: 'right', fillColor: '#065f46', color: '#ffffff', margin: [6, 5, 6, 5] },
      { text: '%', bold: true, fontSize: 9, alignment: 'right', fillColor: '#065f46', color: '#ffffff', margin: [6, 5, 6, 5] }
    ]
  ];

  // Agrupar por bitola (espessura x largura) somando eventuais espécies diferentes para o quadro geral
  const bitolasResumoMap = new Map<string, { esp: number; larg: number; pecas: number; ml: number; m3: number }>();
  resumos.porBitola.forEach(b => {
    const key = `${b.espessura}_${b.largura}`;
    const prev = bitolasResumoMap.get(key);
    if (prev) {
      prev.pecas += b.totalPecas;
      prev.ml += b.totalMl;
      prev.m3 += b.totalM3;
    } else {
      bitolasResumoMap.set(key, {
        esp: b.espessura,
        larg: b.largura,
        pecas: b.totalPecas,
        ml: b.totalMl,
        m3: b.totalM3
      });
    }
  });

  const bitolasResumoOrdenadas = Array.from(bitolasResumoMap.values()).sort((a, b) => {
    if (a.esp !== b.esp) return a.esp - b.esp;
    return a.larg - b.larg;
  });

  bitolasResumoOrdenadas.forEach((b, idx) => {
    const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    const perc = totalGeralM3 > 0 ? (b.m3 / totalGeralM3) * 100 : 0;
    const isQuadrado = b.esp === b.larg && b.esp >= 15;
    const labelBitola = isQuadrado
      ? `QUADRADO ${formatarBitola(b.esp, b.larg, ' X ')}`
      : `BITOLA ${formatarBitola(b.esp, b.larg, ' X ')}`;

    resumoBody.push([
      { text: labelBitola, bold: true, fontSize: 9, fillColor: bg, color: '#0f172a', margin: [6, 4, 6, 4] },
      { text: String(b.pecas), fontSize: 9, alignment: 'right', fillColor: bg, color: '#334155', margin: [6, 4, 6, 4] },
      { text: formatNumBr(b.ml, 2), fontSize: 9, alignment: 'right', fillColor: bg, color: '#334155', margin: [6, 4, 6, 4] },
      { text: formatNumBr(b.m3, 3), bold: true, fontSize: 9, alignment: 'right', fillColor: bg, color: '#065f46', margin: [6, 4, 6, 4] },
      { text: `${formatNumBr(perc, 1)}%`, fontSize: 8.5, alignment: 'right', fillColor: bg, color: '#64748b', margin: [6, 4, 6, 4] }
    ]);
  });

  resumoBody.push([
    { text: 'TOTAL GERAL', bold: true, fontSize: 9.5, fillColor: '#d1fae5', color: '#065f46', margin: [6, 6, 6, 6] },
    { text: String(totalPecasGeral), bold: true, fontSize: 9.5, alignment: 'right', fillColor: '#d1fae5', color: '#065f46', margin: [6, 6, 6, 6] },
    { text: formatNumBr(totalGeralMl, 2), bold: true, fontSize: 9.5, alignment: 'right', fillColor: '#d1fae5', color: '#065f46', margin: [6, 6, 6, 6] },
    { text: `${formatNumBr(totalGeralM3, 3)} m³`, bold: true, fontSize: 10, alignment: 'right', fillColor: '#d1fae5', color: '#065f46', margin: [6, 6, 6, 6] },
    { text: '100,0%', bold: true, fontSize: 9, alignment: 'right', fillColor: '#d1fae5', color: '#065f46', margin: [6, 6, 6, 6] }
  ]);

  content.push({
    table: {
      headerRows: 1,
      widths: ['*', 80, 130, 110, 65],
      body: resumoBody
    },
    layout: {
      hLineWidth: () => 0.6,
      vLineWidth: () => 0.6,
      hLineColor: () => '#94a3b8',
      vLineColor: () => '#cbd5e1'
    }
  });

  // Assinaturas no rodapé da última página
  content.push({
    marginTop: 45,
    columns: [
      {
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 220, y2: 0, lineWidth: 1 }] },
          { text: 'Assinatura da Empresa', alignment: 'center', marginTop: 5, fontSize: 9 }
        ],
        alignment: 'center'
      },
      {
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 220, y2: 0, lineWidth: 1 }] },
          { text: 'Assinatura do Motorista/Cliente', alignment: 'center', marginTop: 5, fontSize: 9 }
        ],
        alignment: 'center'
      }
    ]
  });

  const docDefinition: any = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [20, 20, 20, 20],
    content,
    defaultStyle: {
      font: 'Roboto',
      fontSize: 8.5,
      color: '#374151'
    }
  };

  return pdfMake.createPdf(docDefinition);
};

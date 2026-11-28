/**
 * Khai báo và thực thi các công cụ văn phòng (bảng tính) cho AI qua máy chủ MCP `egovai-desktop`.
 * Các công cụ này luôn bật (không phụ thuộc nút "Điều khiển máy") vì chỉ đọc tệp và ghi ra bản sao.
 */
import {
  createWorkbook,
  inspectWorkbook,
  queryWorkbook,
  readRange,
  writeCells,
  type CreateArgs,
  type QueryArgs,
  type ReadRangeArgs,
  type WriteCellsArgs,
  type WriteResult
} from './xlsxTools'
import type { OfficeWrittenEvent } from '../../../shared/types'

export interface OfficeToolDef {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

const pathProp = { type: 'string', description: 'Đường dẫn tuyệt đối tới tệp bảng tính (.xlsx, .xls, .xlsm, .ods, .csv).' }
const sheetProp = {
  type: 'string',
  description: 'Tên sheet hoặc số thứ tự ("1", "2"…). Bỏ trống = sheet đầu tiên.'
}
const columnProp = { type: 'string', description: 'Tên tiêu đề cột hoặc chữ cái cột ("C").' }

export const OFFICE_MCP_TOOLS: OfficeToolDef[] = [
  {
    name: 'xlsx_inspect',
    description:
      'Xem cấu trúc tệp bảng tính: các sheet, vùng dữ liệu, hàng tiêu đề, tên cột, số ô công thức, ô gộp và vài dòng đầu. Gọi đầu tiên khi gặp tệp Excel.',
    inputSchema: {
      type: 'object',
      properties: { path: pathProp, previewRows: { type: 'number', description: 'Số dòng xem trước mỗi sheet (mặc định 5).' } },
      required: ['path']
    }
  },
  {
    name: 'xlsx_read_range',
    description:
      'Đọc một vùng ô dạng bảng (kèm số hàng, chữ cột). Tối đa 200 hàng mỗi lần, dùng offset để đọc tiếp. range ví dụ "A1:G50", "A:D", "5:40".',
    inputSchema: {
      type: 'object',
      properties: {
        path: pathProp,
        sheet: sheetProp,
        range: { type: 'string', description: 'Vùng cần đọc. Bỏ trống = toàn bộ sheet.' },
        offset: { type: 'number', description: 'Bỏ qua N hàng đầu của vùng (đọc trang tiếp theo).' },
        limit: { type: 'number', description: 'Số hàng tối đa (mặc định 50, tối đa 200).' },
        showFormulas: { type: 'boolean', description: 'Liệt kê thêm công thức của các ô.' }
      },
      required: ['path']
    }
  },
  {
    name: 'xlsx_query',
    description:
      'Lọc, nhóm và tính toán trên bảng (sum, count, avg, min, max, count_distinct) — số liệu chính xác, không cần tự cộng. Tự bỏ qua dòng trống và dòng "Tổng cộng" có sẵn. Không có aggregates/groupBy thì trả về các dòng khớp bộ lọc.',
    inputSchema: {
      type: 'object',
      properties: {
        path: pathProp,
        sheet: sheetProp,
        headerRow: { type: 'number', description: 'Số thứ tự hàng tiêu đề nếu ứng dụng đoán sai.' },
        filters: {
          type: 'array',
          description: 'Điều kiện lọc (AND).',
          items: {
            type: 'object',
            properties: {
              column: columnProp,
              op: {
                type: 'string',
                enum: ['=', '!=', '>', '>=', '<', '<=', 'contains', 'not_contains', 'empty', 'not_empty']
              },
              value: { type: 'string', description: 'Giá trị so sánh (số viết dạng 1234 hoặc 12.5).' }
            },
            required: ['column']
          }
        },
        groupBy: { type: 'array', items: columnProp, description: 'Các cột nhóm.' },
        aggregates: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              column: columnProp,
              fn: { type: 'string', enum: ['sum', 'count', 'avg', 'min', 'max', 'count_distinct'] },
              as: { type: 'string', description: 'Tên cột kết quả.' }
            },
            required: ['fn']
          }
        },
        columns: { type: 'array', items: columnProp, description: 'Cột cần hiện khi chỉ lọc dòng.' },
        sortBy: { type: 'string', description: 'Sắp xếp theo tên cột kết quả hoặc cột nhóm.' },
        sortDesc: { type: 'boolean' },
        limit: { type: 'number', description: 'Số dòng/nhóm tối đa (≤ 200).' }
      },
      required: ['path']
    }
  },
  {
    name: 'xlsx_write_cells',
    description:
      'Ghi giá trị hoặc công thức vào các ô. Luôn ghi ra BẢN SAO "<tên>-AI.xlsx" cạnh tệp gốc (tệp gốc giữ nguyên); nếu path đã là bản "-AI" thì ghi tiếp vào chính nó. Công thức viết như Excel, ví dụ "=SUM(C2:C9)".',
    inputSchema: {
      type: 'object',
      properties: {
        path: pathProp,
        sheet: { type: 'string', description: 'Sheet cần ghi; tên chưa có sẽ tạo sheet mới.' },
        cells: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              ref: { type: 'string', description: 'Địa chỉ ô, ví dụ "H2".' },
              value: { type: 'string', description: 'Giá trị ô; số viết dạng 1234 hoặc 12.5 sẽ được lưu là số.' },
              formula: { type: 'string', description: 'Công thức, ví dụ "=(D2-E2)/D2".' }
            },
            required: ['ref']
          }
        },
        outputPath: { type: 'string', description: 'Tùy chọn: đường dẫn tệp mới để ghi ra.' }
      },
      required: ['path', 'cells']
    }
  },
  {
    name: 'xlsx_create',
    description:
      'Tạo tệp Excel mới (.xlsx) từ dữ liệu dạng mảng hàng. Ô bắt đầu bằng "=" là công thức. Không ghi đè tệp đã có (trừ tệp "-AI").',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Đường dẫn tuyệt đối của tệp cần tạo (.xlsx hoặc .csv).' },
        sheets: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              rows: {
                type: 'array',
                items: { type: 'array', items: { type: 'string' } },
                description: 'Mảng các hàng (mỗi hàng là mảng chuỗi); hàng đầu thường là tiêu đề. Số viết dạng 1234 hoặc 12.5 sẽ được lưu là số.'
              },
              columnWidths: { type: 'array', items: { type: 'number' }, description: 'Độ rộng cột (số ký tự).' }
            },
            required: ['rows']
          }
        }
      },
      required: ['path', 'sheets']
    }
  }
]

export const OFFICE_TOOL_NAMES = new Set(OFFICE_MCP_TOOLS.map((t) => t.name))

export function isOfficeTool(name: string): boolean {
  return OFFICE_TOOL_NAMES.has(name)
}

export interface OfficeToolResult {
  text: string
  isError?: boolean
  /** Tệp vừa được ghi (để giao diện mở/tô sáng). */
  written?: WriteResult
}

type OfficeWrittenListener = (event: OfficeWrittenEvent) => void
const writtenListeners = new Set<OfficeWrittenListener>()

/** Đăng ký nhận sự kiện AI vừa ghi tệp (tiến trình chính chuyển tiếp sang giao diện). */
export function onOfficeWritten(listener: OfficeWrittenListener): () => void {
  writtenListeners.add(listener)
  return () => writtenListeners.delete(listener)
}

function emitWritten(res: WriteResult): void {
  const event: OfficeWrittenEvent = {
    path: res.outputPath,
    sheet: res.sheet ?? '',
    changedRefs: res.changedRefs,
    before: res.before ?? [],
    createdNew: Boolean(res.createdNew)
  }
  for (const l of writtenListeners) {
    try {
      l(event)
    } catch {
      // Không để lỗi giao diện làm hỏng kết quả công cụ.
    }
  }
}

/** Thực thi một công cụ văn phòng; lỗi được trả về dạng thông báo tiếng Việt, không ném ra ngoài. */
export function executeOfficeTool(name: string, args: Record<string, unknown>): OfficeToolResult {
  const result = executeOfficeToolInner(name, args)
  if (result.written) emitWritten(result.written)
  return result
}

function executeOfficeToolInner(name: string, args: Record<string, unknown>): OfficeToolResult {
  try {
    switch (name) {
      case 'xlsx_inspect': {
        const rows = Number(args.previewRows ?? 5)
        return { text: inspectWorkbook(String(args.path ?? ''), Math.min(20, Math.max(0, Number.isFinite(rows) ? rows : 5))) }
      }
      case 'xlsx_read_range':
        return { text: readRange(args as unknown as ReadRangeArgs) }
      case 'xlsx_query':
        return { text: queryWorkbook(args as unknown as QueryArgs) }
      case 'xlsx_write_cells': {
        const res = writeCells(args as unknown as WriteCellsArgs)
        return { text: res.text, written: res }
      }
      case 'xlsx_create': {
        const res = createWorkbook(args as unknown as CreateArgs)
        return { text: res.text, written: res }
      }
      default:
        return { text: `Không hỗ trợ công cụ: ${name}`, isError: true }
    }
  } catch (err) {
    return { text: `Lỗi ${name}: ${err instanceof Error ? err.message : String(err)}`, isError: true }
  }
}

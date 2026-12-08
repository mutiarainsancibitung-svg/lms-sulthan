"""Convert u496471747_lms.sql dump into JSON seed and multi-sheet Google Sheets XLSX."""
import datetime
import json
import pathlib
import re
import xml.sax.saxutils as saxutils
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SQL_PATH = ROOT / "u496471747_lms.sql"
MIGRATION_DIR = ROOT / "migration"

ORDERED_TABLES = [
    "settings",
    "users",
    "classes",
    "class_members",
    "announcements",
    "announcement_classes",
    "materials",
    "material_classes",
    "assignments",
    "assignment_classes",
    "submissions",
    "assignment_returns",
    "meeting_templates",
    "meetings",
    "attendance_sessions",
    "attendances",
    "notifications",
]


def parse_sql_values(values_str):
    rows = []
    i = 0
    n = len(values_str)
    while i < n:
        while i < n and values_str[i] != "(":
            i += 1
        if i >= n:
            break
        i += 1
        row = []
        while i < n:
            while i < n and values_str[i] in " \t\r\n":
                i += 1
            if i >= n:
                break
            if values_str[i] == ")":
                i += 1
                break
            if values_str[i] == "'":
                i += 1
                buf = []
                while i < n:
                    ch = values_str[i]
                    if ch == "\\" and i + 1 < n:
                        nxt = values_str[i + 1]
                        esc_map = {
                            "n": "\n",
                            "r": "\r",
                            "t": "\t",
                            "\\": "\\",
                            "'": "'",
                            '"': '"',
                            "0": "\0",
                        }
                        buf.append(esc_map.get(nxt, nxt))
                        i += 2
                    elif ch == "'" and i + 1 < n and values_str[i + 1] == "'":
                        buf.append("'")
                        i += 2
                    elif ch == "'":
                        i += 1
                        break
                    else:
                        buf.append(ch)
                        i += 1
                row.append("".join(buf))
            else:
                start = i
                while i < n and values_str[i] not in ",)":
                    i += 1
                tok = values_str[start:i].strip()
                if tok.upper() == "NULL":
                    row.append(None)
                elif re.fullmatch(r"-?\d+", tok):
                    row.append(int(tok))
                elif re.fullmatch(r"-?\d+\.\d+", tok):
                    row.append(float(tok))
                else:
                    row.append(tok)
            while i < n and values_str[i] in " \t\r\n":
                i += 1
            if i < n and values_str[i] == ",":
                i += 1
            elif i < n and values_str[i] == ")":
                i += 1
                break
        rows.append(row)
    return rows


def col_letter(idx):
    res = ""
    idx += 1
    while idx > 0:
        idx, rem = divmod(idx - 1, 26)
        res = chr(65 + rem) + res
    return res


def xml_esc(val):
    if val is None:
        return ""
    s = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F]", "", str(val))
    return saxutils.escape(s)


def write_xlsx(path, sheets):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        ct_overrides = [
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
        ]
        wb_sheets = []
        wb_rels = [
            '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        ]
        for idx, (sname, headers, rows) in enumerate(sheets, start=1):
            ct_overrides.append(
                f'<Override PartName="/xl/worksheets/sheet{idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            )
            wb_sheets.append(
                f'<sheet name="{xml_esc(sname[:31])}" sheetId="{idx}" r:id="rId{idx}"/>'
            )
            wb_rels.append(
                f'<Relationship Id="rId{idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{idx}.xml"/>'
            )
            all_rows = [headers] + rows
            row_xml = []
            for r_idx, r_vals in enumerate(all_rows, start=1):
                cells = []
                for c_idx, val in enumerate(r_vals):
                    ref = f"{col_letter(c_idx)}{r_idx}"
                    style = ' s="1"' if r_idx == 1 else ""
                    if val is None or val == "":
                        continue
                    elif isinstance(val, (int, float)) and not isinstance(val, bool):
                        cells.append(f'<c r="{ref}"{style}><v>{val}</v></c>')
                    else:
                        cells.append(
                            f'<c r="{ref}" t="inlineStr"{style}><is><t xml:space="preserve">{xml_esc(val)}</t></is></c>'
                        )
                row_xml.append(f'<row r="{r_idx}">{"".join(cells)}</row>')
            ws_xml = (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
                f'<sheetData>{"".join(row_xml)}</sheetData>'
                "</worksheet>"
            )
            z.writestr(f"xl/worksheets/sheet{idx}.xml", ws_xml.encode("utf-8"))

        z.writestr(
            "[Content_Types].xml",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                '<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>'
                '<Default Extension="xml" ContentType="application/xml"/>'
                f'{"".join(ct_overrides)}'
                "</Types>"
            ).encode("utf-8"),
        )
        z.writestr(
            "_rels/.rels",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
                "</Relationships>"
            ).encode("utf-8"),
        )
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                f'{"".join(wb_rels)}'
                "</Relationships>"
            ).encode("utf-8"),
        )
        z.writestr(
            "xl/workbook.xml",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                f'<sheets>{"".join(wb_sheets)}</sheets>'
                "</workbook>"
            ).encode("utf-8"),
        )
        z.writestr(
            "xl/styles.xml",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
                '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2563EB"/></patternFill></fill></fills>'
                '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
                '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
                '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'
                "</styleSheet>"
            ).encode("utf-8"),
        )


def main():
    sql = SQL_PATH.read_text(encoding="utf-8", errors="replace")
    table_cols = {}
    for m in re.finditer(r"CREATE TABLE `([^`]+)` \((.*?)\) ENGINE", sql, re.S):
        tname = m.group(1)
        cols = [
            line.strip().split("`")[1]
            for line in m.group(2).splitlines()
            if line.strip().startswith("`")
        ]
        table_cols[tname] = cols

    data = {t: [] for t in table_cols}
    pos = 0
    pattern = re.compile(r"INSERT INTO `([^`]+)` \(([^)]+)\) VALUES\s*", re.S)
    while True:
        m = pattern.search(sql, pos)
        if not m:
            break
        tname = m.group(1)
        cols = [c.strip().strip("`") for c in m.group(2).split(",")]
        i = m.end()
        n = len(sql)
        in_sq = False
        while i < n:
            ch = sql[i]
            if in_sq:
                if ch == "\\" and i + 1 < n:
                    i += 2
                    continue
                elif ch == "'" and i + 1 < n and sql[i + 1] == "'":
                    i += 2
                    continue
                elif ch == "'":
                    in_sq = False
            else:
                if ch == "'":
                    in_sq = True
                elif ch == ";":
                    break
            i += 1
        for r in parse_sql_values(sql[m.end() : i]):
            data.setdefault(tname, []).append(dict(zip(cols, r)))
        pos = i + 1

    for m in data.get("materials", []):
        m.setdefault("material_type", "link")
        m.setdefault("drive_file_id", "")
        m.setdefault("file_name", "")
        m.setdefault("file_mime", "")
        m.setdefault("file_size", 0)

    for s in data.get("submissions", []):
        s.setdefault("submission_type", "link")
        s.setdefault("drive_file_id", "")
        s.setdefault("file_name", "")
        s.setdefault("file_mime", "")
        s.setdefault("file_size", 0)

    for u in data.get("users", []):
        u.setdefault("auth_v2_hash", "")

    if "auth_v2_hash" not in table_cols["users"]:
        table_cols["users"].append("auth_v2_hash")
    for col in ["material_type", "drive_file_id", "file_name", "file_mime", "file_size"]:
        if col not in table_cols["materials"]:
            table_cols["materials"].append(col)
    for col in ["submission_type", "drive_file_id", "file_name", "file_mime", "file_size"]:
        if col not in table_cols["submissions"]:
            table_cols["submissions"].append(col)

    MIGRATION_DIR.mkdir(exist_ok=True)
    seed_out = {
        "meta": {
            "source": SQL_PATH.name,
            "migrated_at": datetime.datetime.now().isoformat(),
            "version": "2.0",
        },
        "schema": table_cols,
        "tables": {t: data.get(t, []) for t in ORDERED_TABLES},
    }
    (MIGRATION_DIR / "lms-seed-data.json").write_text(
        json.dumps(seed_out, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    sheets = [
        (t, table_cols[t], [[row.get(col) for col in table_cols[t]] for row in seed_out["tables"][t]])
        for t in ORDERED_TABLES
    ]
    write_xlsx(MIGRATION_DIR / "LMS_Database_Google_Sheets.xlsx", sheets)
    print("Migration complete.")


if __name__ == "__main__":
    main()

#!/usr/bin/env python
"""Converts the ADWIA workbook into data/seed/adwia/*.json and writes the synthetic
second company (nova-labs) and data/seed/platform.json.

Usage:  python scripts/import-workbook.py [path-to-workbook.xlsx]
Requires: pip install openpyxl
"""
import datetime as dt
import json
import random
import re
import sys
import warnings
from pathlib import Path

import openpyxl

warnings.filterwarnings("ignore")

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "data" / "seed"
DEFAULT_WB = ROOT.parent / "R.M Evalution from 1 to 500.xlsx"
NOW = "2026-12-30T00:00:00.000Z"


def write(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def collection(items):
    return {"revision": 1, "updatedAt": NOW, "items": items}


def txt(v):
    if v is None:
        return None
    s = str(v).strip()
    if s in ("", "#N/A", "None"):
        return None
    return s


def iso(v):
    if isinstance(v, dt.datetime):
        return v.date().isoformat()
    if isinstance(v, dt.date):
        return v.isoformat()
    return None  # time cells (00:00) and empties


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s or "").strip().lower()


def t(en, ar):
    return {"en": en, "ar": ar}


# --------------------------------------------------------------------------- templates
def pharma_template():
    def opt(k, en, ar, p):
        return {"key": k, "label": t(en, ar), "points": p}

    return {
        "version": 1,
        "name": "PHARMA_RM_STANDARD_100",
        "criteria": [
            {"key": "delivery", "label": t("Delivery", "التسليم"), "weight": 25, "options": [
                opt("ON_TIME", "On time", "في الموعد", 25),
                opt("DELAY_1W", "Delay 1 week", "تأخير أسبوع", 20),
                opt("DELAY_1M", "Delay up to 1 month", "تأخير حتى شهر", 15),
                opt("DELAY_2M", "Delay 1 to 2 months", "تأخير من شهر إلى شهرين", 10),
                opt("DELAY_OVER_2M", "Delay more than 2 months", "تأخير أكثر من شهرين", 0)]},
            {"key": "price", "label": t("Price", "السعر"), "weight": 10, "options": [
                opt("LOWER", "Lower", "أقل", 10),
                opt("COMPARABLE", "Comparable", "مماثل", 5),
                opt("HIGHER", "Higher", "أعلى", 0)]},
            {"key": "quantity", "label": t("Quantity", "الكمية"), "weight": 15, "options": [
                opt("GOOD", "Good", "جيد", 15),
                opt("MODERATE", "Moderate", "متوسط", 10),
                opt("POOR", "Poor", "ضعيف", 5)]},
            {"key": "quality", "label": t("Quality", "الجودة"), "weight": 50, "options": [
                opt("PASS", "Pass", "مطابق", 50),
                opt("FAIL", "Fail", "غير مطابق", 0)]},
        ],
        "decisions": [
            {"key": "CONFORM", "label": t("Conform", "مطابق"), "tone": "success", "linkedCriterion": "quality", "linkedOption": "PASS"},
            {"key": "REJECT", "label": t("Reject", "مرفوض"), "tone": "danger", "linkedCriterion": "quality", "linkedOption": "FAIL"},
            {"key": "HOLD", "label": t("Hold", "معلق"), "tone": "warning", "linkedCriterion": "quality", "linkedOption": None},
        ],
        "bands": [
            {"key": "ACCEPTED", "label": t("Accepted Performance", "أداء مقبول"), "minPercent": 80, "tone": "success"},
            {"key": "CONDITIONAL", "label": t("Conditionally Accepted", "مقبول بشروط"), "minPercent": 60, "tone": "warning"},
            {"key": "REJECTED", "label": t("Rejected Performance", "أداء مرفوض"), "minPercent": 0, "tone": "danger"},
        ],
    }


def nova_template():
    def opt(k, en, ar, p):
        return {"key": k, "label": t(en, ar), "points": p}

    return {
        "version": 1,
        "name": "Nova Labs supplier scorecard",
        "criteria": [
            {"key": "quality", "label": t("Quality", "الجودة"), "weight": 40, "options": [
                opt("EXCELLENT", "Excellent", "ممتاز", 40), opt("ACCEPTABLE", "Acceptable", "مقبول", 25), opt("POOR", "Poor", "ضعيف", 0)]},
            {"key": "delivery", "label": t("Delivery", "التسليم"), "weight": 20, "options": [
                opt("EARLY_ON_TIME", "On time or early", "في الموعد أو مبكر", 20), opt("LATE", "Late", "متأخر", 10), opt("VERY_LATE", "Very late", "متأخر جدا", 0)]},
            {"key": "documentation", "label": t("Documentation", "المستندات"), "weight": 15, "options": [
                opt("COMPLETE", "Complete", "مكتمل", 15), opt("MINOR_GAPS", "Minor gaps", "نواقص بسيطة", 8), opt("MISSING", "Missing", "مفقود", 0)]},
            {"key": "packaging", "label": t("Packaging", "التغليف"), "weight": 15, "options": [
                opt("INTACT", "Intact", "سليم", 15), opt("DAMAGED", "Damaged", "تالف", 0)]},
            {"key": "service", "label": t("Service", "الخدمة"), "weight": 10, "options": [
                opt("RESPONSIVE", "Responsive", "متجاوب", 10), opt("SLOW", "Slow", "بطيء", 4), opt("NONE", "No response", "لا استجابة", 0)]},
        ],
        "decisions": [
            {"key": "APPROVED", "label": t("Approved", "معتمد"), "tone": "success", "linkedCriterion": "quality", "linkedOption": "EXCELLENT"},
            {"key": "CONDITIONAL", "label": t("Conditional release", "إفراج مشروط"), "tone": "warning", "linkedCriterion": "quality", "linkedOption": "ACCEPTABLE"},
            {"key": "REJECTED", "label": t("Rejected", "مرفوض"), "tone": "danger", "linkedCriterion": "quality", "linkedOption": "POOR"},
            {"key": "QUARANTINE", "label": t("Quarantine", "حجر"), "tone": "neutral", "linkedCriterion": None, "linkedOption": None},
        ],
        "bands": [
            {"key": "PREFERRED", "label": t("Preferred supplier", "مورد مفضل"), "minPercent": 90, "tone": "success"},
            {"key": "APPROVED", "label": t("Approved supplier", "مورد معتمد"), "minPercent": 75, "tone": "success"},
            {"key": "WATCH", "label": t("Watch list", "قائمة المراقبة"), "minPercent": 50, "tone": "warning"},
            {"key": "BLOCKED", "label": t("Blocked", "محظور"), "minPercent": 0, "tone": "danger"},
        ],
    }


def adwia_company():
    return {
        "id": "adwia",
        "name": "ADWIA Pharmaceuticals",
        "shortName": "ADWIA",
        "department": "QA Department",
        "logoDataUrl": None,
        "primaryColor": "#0E7C86",
        "qcNoPattern": "R {n}/{yy}",
        "materialTypes": [{"prefix": "11", "type": "API"}, {"prefix": "12", "type": "EXCIPIENT"}],
        "forms": {
            "consignment": {"title": "Consignment Evaluation Sheet", "code": "FQA-P-050/03", "issueNo": "12", "issueDate": "2026-10-01"},
            "performance": {"title": "Supplier Performance Evaluation Sheet", "code": "FQA-P-050/04", "issueNo": "12", "issueDate": "2026-10-01"},
        },
        "expiryWarningDays": 180,
        "templates": [pharma_template()],
        "activeTemplateVersion": 1,
        "active": True,
        "createdAt": NOW,
    }


# --------------------------------------------------------------------------- ADWIA
def build_adwia(wb_path: Path):
    wb = openpyxl.load_workbook(wb_path, data_only=True)
    ws = wb["1 to 500 data"]
    rows = [r for r in ws.iter_rows(min_row=2, max_row=ws.max_row, values_only=True) if any(c not in (None, "") for c in r)]
    assert len(rows) == 500, f"expected 500 rows, got {len(rows)}"

    sap = wb["SAP SUPPLIERS"]
    suppliers = []
    by_name = {}
    for r in sap.iter_rows(min_row=2, values_only=True):
        code, name = txt(r[0]), txt(r[1])
        if not code or not name:
            continue
        s = {"id": f"sup-{code}", "erpCode": code, "name": name, "street": txt(r[2]), "city": txt(r[3]),
             "country": txt(r[4]), "inErpMaster": True, "active": True}
        suppliers.append(s)
        by_name.setdefault(norm(name), s)  # duplicate names keep separate ERP codes; lookups use the first
    erp_count = len(suppliers)

    template = pharma_template()
    points = {c["key"]: {o["key"]: o["points"] for o in c["options"]} for c in template["criteria"]}
    extra = 0
    consignments = []
    total_expected = 0
    total_col_r = 0
    total_seed = 0
    for r in rows:
        ser, qc, rm_code, rm_name, sb, sap_b, mfg, exp, sup, sup_addr, man, man_addr, dec, qpoint, dl, pr, qty, tscore = r[:18]
        sup_name = txt(sup) or "Unknown supplier"
        s = by_name.get(norm(sup_name))
        if s is None:
            extra += 1
            s = {"id": f"sup-x{extra:03d}", "erpCode": None, "name": sup_name, "street": None, "city": None,
                 "country": txt(sup_addr), "inErpMaster": False, "active": True}
            suppliers.append(s)
            by_name[norm(sup_name)] = s
        serial = int(ser) if ser not in (None, "") else 500
        decision = {"Conform": "CONFORM", "Reject": "REJECT", "Hold": "HOLD"}[str(dec).strip()]
        quality = None
        if decision == "CONFORM":
            quality = "PASS"
        elif decision == "REJECT":
            quality = "FAIL"
        scores = {"delivery": None, "price": None, "quantity": None, "quality": quality}
        total_seed += points["quality"][quality] if quality else 0
        total_expected += int(qpoint or 0)  # column N "QC Point"
        if int(tscore or 0) != int(qpoint or 0):
            print(f"       NOTE workbook quirk: serial {serial} {qc} decision {dec}: QC Point {qpoint!r} but T.Score {tscore!r}")
        total_col_r += int(tscore or 0)
        sap_text = txt(sap_b)
        if sap_text in ("0", "00"):
            sap_text = None
        consignments.append({
            "id": f"con-{serial:04d}", "serial": serial, "qcNo": str(qc).strip(),
            "rmCode": str(rm_code).strip(), "rmName": str(rm_name).strip(),
            "supplierBatchNo": str(sb).strip() if sb not in (None, "") else "",
            "sapBatchNo": sap_text, "mfgDate": iso(mfg), "expDate": iso(exp), "receivedDate": None,
            "supplierId": s["id"], "manufacturerName": txt(man) or "", "manufacturerCountry": txt(man_addr),
            "decision": decision, "templateVersion": 1, "scores": scores, "remarks": None, "repeatGroupId": None,
            "createdAt": NOW, "updatedAt": NOW, "createdBy": "seed", "updatedBy": "seed",
        })

    # repeat groups
    by_serial = {c["serial"]: c for c in consignments}
    groups = []
    for r in wb["note & Repeated lots"].iter_rows(values_only=True):
        cell = r[0]
        if cell is None or not re.fullmatch(r"\d+(=\d+)+", str(cell).strip()):
            continue
        serials = [int(x) for x in str(cell).strip().split("=")]
        gid = f"rg-{len(groups) + 1:02d}"
        groups.append({"id": gid, "serials": serials, "consignmentIds": [by_serial[x]["id"] for x in serials]})
        for x in serials:
            by_serial[x]["repeatGroupId"] = gid

    consignments.sort(key=lambda c: c["serial"])
    out = SEED / "adwia"
    write(out / "company.json", {"revision": 1, "updatedAt": NOW, "company": adwia_company()})
    write(out / "consignments.json", collection(consignments))
    write(out / "suppliers.json", collection(suppliers))
    write(out / "evaluations.json", collection([]))
    write(out / "repeat-groups.json", collection(groups))

    n = len(consignments)
    cnt = lambda k: sum(1 for c in consignments if c["decision"] == k)
    print(f"ADWIA: {n} lots, CONFORM {cnt('CONFORM')}, REJECT {cnt('REJECT')}, HOLD {cnt('HOLD')}")
    print(f"       suppliers {len(suppliers)} ({erp_count} ERP + {extra} register-only), repeat groups {len(groups)}")
    print(f"       score sum seed {total_seed} = column N sum {total_expected}; workbook column R sum {total_col_r}")
    materials = {(c["rmCode"], c["rmName"]) for c in consignments}
    print(f"       materials {len(materials)}")
    assert (n, cnt("CONFORM"), cnt("REJECT"), cnt("HOLD")) == (500, 490, 9, 1)
    assert total_seed == total_expected, "score sum mismatch (column N)"
    return consignments


# --------------------------------------------------------------------------- Nova Labs (synthetic)
def build_nova():
    rnd = random.Random(20261230)
    template = nova_template()
    pts = {c["key"]: {o["key"]: o["points"] for o in c["options"]} for c in template["criteria"]}
    suppliers = [
        ("sup-nv-01", "NV-1001", "Helio Chemicals GmbH", "Industriestr. 4", "Hamburg", "Germany"),
        ("sup-nv-02", "NV-1002", "Orchid Fine Ingredients", "12 Harbour Rd", "Mumbai", "India"),
        ("sup-nv-03", "NV-1003", "Lumina Excipients SA", "Av. Central 88", "Barcelona", "Spain"),
        ("sup-nv-04", "NV-1004", "Pacific Bio Supplies", "88 Nanjing Rd", "Shanghai", "China"),
        ("sup-nv-05", "NV-1005", "Delta Packaging Co.", "Plot 7 Free Zone", "Dubai", "United Arab Emirates"),
        ("sup-nv-06", "NV-1006", "Cedar Pharma Trading", "Rue du Port 5", "Beirut", "Lebanon"),
        ("sup-nv-07", "NV-1007", "Borealis Solvents AB", "Kemivagen 2", "Gothenburg", "Sweden"),
        ("sup-nv-08", "NV-1008", "Sahara Minerals Ltd", "14 Industrial Zone", "Cairo", "Egypt"),
    ]
    sup_items = [{"id": a, "erpCode": b, "name": c, "street": d, "city": e, "country": f, "inErpMaster": True, "active": True}
                 for a, b, c, d, e, f in suppliers]
    materials = [("10000101", "Paracetamol"), ("10000102", "Metformin HCl"), ("10000103", "Atorvastatin Calcium"),
                 ("20000201", "Microcrystalline Cellulose"), ("20000202", "Magnesium Stearate"), ("20000203", "Lactose Monohydrate"),
                 ("30000301", "HDPE Bottle 100 ml"), ("30000302", "Aluminium Foil")]
    quality_by_decision = {"APPROVED": "EXCELLENT", "CONDITIONAL": "ACCEPTABLE", "REJECTED": "POOR", "QUARANTINE": None}
    items = []
    base = dt.date(2026, 1, 5)
    for i in range(1, 41):
        m = materials[rnd.randrange(len(materials))]
        s = sup_items[rnd.randrange(len(sup_items))]
        roll = rnd.random()
        decision = "APPROVED" if roll < 0.7 else "CONDITIONAL" if roll < 0.82 else "REJECTED" if roll < 0.92 else "QUARANTINE"
        mfg = base + dt.timedelta(days=rnd.randrange(0, 330))
        exp = mfg + dt.timedelta(days=rnd.choice([365, 540, 730, 1095]))
        scores = {"quality": quality_by_decision[decision]}
        for crit, weights in (("delivery", [("EARLY_ON_TIME", .7), ("LATE", .22), ("VERY_LATE", .08)]),
                              ("documentation", [("COMPLETE", .75), ("MINOR_GAPS", .2), ("MISSING", .05)]),
                              ("packaging", [("INTACT", .88), ("DAMAGED", .12)]),
                              ("service", [("RESPONSIVE", .7), ("SLOW", .25), ("NONE", .05)])):
            x, acc, pick = rnd.random(), 0, weights[-1][0]
            for k, w in weights:
                acc += w
                if x < acc:
                    pick = k
                    break
            scores[crit] = pick
        if i % 13 == 0:  # a few incomplete lots
            scores["service"] = None
        items.append({
            "id": f"con-{i:04d}", "serial": i, "qcNo": f"NL-{i}/26", "rmCode": m[0], "rmName": m[1],
            "supplierBatchNo": f"B{rnd.randrange(10000, 99999)}", "sapBatchNo": None,
            "mfgDate": mfg.isoformat(), "expDate": exp.isoformat(), "receivedDate": (mfg + dt.timedelta(days=rnd.randrange(5, 40))).isoformat(),
            "supplierId": s["id"], "manufacturerName": s["name"], "manufacturerCountry": s["country"],
            "decision": decision, "templateVersion": 1, "scores": scores, "remarks": None, "repeatGroupId": None,
            "createdAt": NOW, "updatedAt": NOW, "createdBy": "seed", "updatedBy": "seed",
        })
    company = {
        "id": "nova-labs", "name": "Nova Labs (demo)", "shortName": "Nova Labs", "department": "Quality Assurance",
        "logoDataUrl": None, "primaryColor": "#5B3FD0", "qcNoPattern": "NL-{n}/{yy}",
        "materialTypes": [{"prefix": "10", "type": "API"}, {"prefix": "20", "type": "EXCIPIENT"}],
        "forms": {
            "consignment": {"title": "Incoming Material Scorecard", "code": "NL-QA-021", "issueNo": "3", "issueDate": "2026-06-01"},
            "performance": {"title": "Supplier Rating Sheet", "code": "NL-QA-022", "issueNo": "3", "issueDate": "2026-06-01"},
        },
        "expiryWarningDays": 90, "templates": [template], "activeTemplateVersion": 1, "active": True, "createdAt": NOW,
    }
    out = SEED / "nova-labs"
    write(out / "company.json", {"revision": 1, "updatedAt": NOW, "company": company})
    write(out / "consignments.json", collection(items))
    write(out / "suppliers.json", collection(sup_items))
    write(out / "evaluations.json", collection([]))
    write(out / "repeat-groups.json", collection([]))
    print(f"Nova Labs (synthetic): {len(items)} lots, {len(sup_items)} suppliers")


def build_platform():
    companies = [
        {"id": "adwia", "name": "ADWIA Pharmaceuticals", "shortName": "ADWIA", "primaryColor": "#0E7C86", "logoDataUrl": None, "active": True, "hasSeed": True},
        {"id": "nova-labs", "name": "Nova Labs (demo)", "shortName": "Nova Labs", "primaryColor": "#5B3FD0", "logoDataUrl": None, "active": True, "hasSeed": True},
    ]
    users = [
        {"id": "u-sara", "username": "admin", "name": "System Administrator", "title": "Platform Administrator", "platformAdmin": True, "active": True, "memberships": []},
        {"id": "u-nadia", "username": "nadia.farouk", "name": "Nadia Farouk", "title": "QA Manager", "platformAdmin": False, "active": True, "memberships": [{"companyId": "adwia", "role": "QA_MANAGER"}]},
        {"id": "u-omar", "username": "omar.hassan", "name": "Omar Hassan", "title": "QA Officer", "platformAdmin": False, "active": True, "memberships": [{"companyId": "adwia", "role": "QA_OFFICER"}]},
        {"id": "u-mona", "username": "mona.adel", "name": "Mona Adel", "title": "Viewer", "platformAdmin": False, "active": True, "memberships": [{"companyId": "adwia", "role": "VIEWER"}]},
        {"id": "u-karim", "username": "karim.nabil", "name": "Karim Nabil", "title": "QA Manager, Nova Labs", "platformAdmin": False, "active": True,
         "memberships": [{"companyId": "nova-labs", "role": "QA_MANAGER"}, {"companyId": "adwia", "role": "VIEWER"}]},
    ]
    write(SEED / "platform.json", {"revision": 1, "updatedAt": NOW, "companies": companies, "users": users})
    print("platform.json: 2 companies, 5 users")


if __name__ == "__main__":
    wb_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_WB
    build_adwia(wb_path)
    build_nova()
    build_platform()

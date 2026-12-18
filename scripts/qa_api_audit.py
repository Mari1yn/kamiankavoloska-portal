#!/usr/bin/env python3
"""Read-only API, Tree Anomaly & Search Precision Auditor for kamiankavoloska.org."""
import collections
import json
import os
import sys
import time
import urllib.parse
import urllib.request

BASE = os.environ.get("QA_BASE_URL", "https://kamiankavoloska.org").rstrip("/") + "/api"
UA = "Mozilla/5.0 (compatible; KamiankaQA/1.0; +https://kamiankavoloska.org)"


def api_get(path):
    t0 = time.time()
    req = urllib.request.Request(f"{BASE}/{path}", headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
        return r.status, json.loads(raw.decode("utf-8")), len(raw), round(time.time() - t0, 2)


def main():
    sample_pids = [
        36272, 16580, 12720, 15980, 12729, 59190, 16904, 16591,
        100, 500, 1200, 2500, 4723, 6513, 6555, 10000, 12728,
        15796, 18000, 20000, 25000, 31000, 38000, 45000, 55000, 60000
    ]

    report = {
        "base": BASE,
        "checked_persons": 0,
        "api_errors": [],
        "pick_precision_issues": [],
        "dup_children_profile": [],
        "dup_children_tree": [],
        "age_anomalies": [],
        "symmetry_mismatches": [],
        "self_loops": [],
        "slow_endpoints": [],
    }

    # 1. Precision checks on /api/records/pick
    pick_tests = [
        {"label": "Дмитро Сулим (M) — death", "params": {"type": "death", "mode": "self", "strict": "1", "person_name": "Дмитро", "person_surname": "Сулим", "person_gender": "M", "q": "Сулим Дмитро"}},
        {"label": "Дмитро Сулим (M) — birth", "params": {"type": "birth", "mode": "self", "strict": "1", "person_name": "Дмитро", "person_surname": "Сулим", "person_gender": "M", "q": "Сулим Дмитро"}},
        {"label": "Дмитро Сулим (M) — grave", "params": {"type": "grave", "mode": "self", "strict": "1", "person_name": "Дмитро", "person_surname": "Сулим", "person_gender": "M", "q": "Сулим Дмитро"}},
        {"label": "Дмитро Сулим (M) — child_birth", "params": {"type": "birth", "mode": "child", "strict": "1", "person_name": "Дмитро", "person_surname": "Сулим", "parent_role": "father", "exclude_person_id": "36272", "q": ""}},
        {"label": "Катерина Петрик (F) — child_birth", "params": {"type": "birth", "mode": "child", "strict": "1", "person_name": "Катерина", "person_surname": "Петрик", "parent_role": "mother", "exclude_person_id": "12720", "q": ""}},
    ]
    for pt in pick_tests:
        qs = urllib.parse.urlencode(pt["params"])
        try:
            _, d, _, _ = api_get(f"records/pick?{qs}")
            bad = []
            for it in (d.get("items") or []):
                if pt["params"]["mode"] == "self":
                    title = (it.get("title") or "").lower()
                    if pt["params"]["person_name"].lower() not in title.split()[:1]:
                        bad.append(f"wrong name: {it.get('title')} (#{it.get('id')})")
                else:
                    if pt["params"]["parent_role"] == "father":
                        if (it.get("fatherName") or "").strip().split()[:1] != [pt["params"]["person_name"]]:
                            bad.append(f"wrong father: {it.get('title')} father={it.get('fatherName')}")
                    else:
                        if (it.get("motherName") or "").strip().split()[:1] != [pt["params"]["person_name"]]:
                            bad.append(f"wrong mother: {it.get('title')} mother={it.get('motherName')}")
            if bad:
                report["pick_precision_issues"].append({"test": pt["label"], "bad": bad[:5]})
        except Exception as e:
            report["api_errors"].append(f"pick {pt['label']}: {e}")

    # 2. Tree & Profile Integrity Audit
    checked_pairs = set()
    for pid in sample_pids:
        try:
            _, prof, _, dt_p = api_get(f"profile?type=person&id={pid}")
            _, tree, _, dt_t = api_get(f"tree?type=person&id={pid}")
        except Exception as e:
            report["api_errors"].append(f"person/{pid}: {e}")
            continue

        report["checked_persons"] += 1
        if dt_p > 3.0:
            report["slow_endpoints"].append(f"profile/person/{pid}: {dt_p}s")
        if dt_t > 5.0:
            report["slow_endpoints"].append(f"tree/person/{pid}: {dt_t}s")

        disp = prof.get("display") or {}
        full_name = f"{disp.get('name', '')} {disp.get('surname', '')}".strip()
        root = tree.get("root") or {}
        desc = tree.get("descendants") or []
        spouses = root.get("spouses") or []

        # Duplicate children in profile
        ch_sig = collections.Counter(
            (str(c.get("name") or "").strip(), str(c.get("surname") or "").strip(), str(c.get("birth_date") or c.get("year") or "").strip())
            for c in (prof.get("children") or [])
        )
        for sig, cnt in ch_sig.items():
            if cnt > 1 and sig[0]:
                report["dup_children_profile"].append(f"{full_name} (#{pid}): {sig[0]} {sig[1]} ({sig[2]}) x{cnt}")

        # Duplicate children in tree & self-loops
        d_ids = collections.Counter(str(d.get("birthId") or d.get("personId") or "") for d in desc)
        for did, cnt in d_ids.items():
            if did and cnt > 1:
                report["dup_children_tree"].append(f"{full_name} (#{pid}): child #{did} x{cnt}")
        for d in desc:
            if str(d.get("personId") or "") == str(pid):
                report["self_loops"].append(f"{full_name} (#{pid})")

        # Age anomalies
        root_by = None
        for cand in [root.get("birthYear"), (prof.get("birth") or {}).get("year"), (prof.get("canonicalPerson") or {}).get("birth_year")]:
            if cand and str(cand).isdigit():
                root_by = int(cand)
                break
        if root_by:
            for d in desc:
                cy = d.get("birthYear")
                if cy and str(cy).isdigit():
                    diff = int(cy) - root_by
                    if diff < 13 or diff > 68:
                        report["age_anomalies"].append(f"{full_name} (#{pid}, b.{root_by}) -> {d.get('name', '')} (b.{cy}) [diff={diff}y]")

        # 1-to-1 spouse symmetry
        if len(spouses) == 1 and len(checked_pairs) < 12:
            sp = spouses[0]
            sp_pid = str(sp.get("personId") or "")
            if sp_pid and tuple(sorted([str(pid), sp_pid])) not in checked_pairs:
                checked_pairs.add(tuple(sorted([str(pid), sp_pid])))
                try:
                    _, sp_tree, _, _ = api_get(f"tree?type=person&id={sp_pid}")
                    sp_sp = (sp_tree.get("root") or {}).get("spouses") or []
                    sp_desc = sp_tree.get("descendants") or []
                    if len(sp_sp) == 1 and len(desc) != len(sp_desc):
                        report["symmetry_mismatches"].append(
                            f"{full_name} (#{pid}, {len(desc)} ch) vs {sp.get('name', '')} {sp.get('surname', '')} (#{sp_pid}, {len(sp_desc)} ch)"
                        )
                except Exception as e:
                    report["api_errors"].append(f"spouse tree person/{sp_pid}: {e}")

    out_path = os.environ.get("QA_API_REPORT", "qa_api_report.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))

    # Fail CI on critical regressions (API errors, self-loops, or pick precision leaks)
    if report["api_errors"] or report["self_loops"] or report["pick_precision_issues"]:
        sys.exit(1)


if __name__ == "__main__":
    main()

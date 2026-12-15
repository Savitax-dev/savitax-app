#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Kiem NGUOI GUI + ket noi hop thu an toan — dung chung cho app_sync.py, mail_sync.py, zalo_label.py.
(Bao cao ra soat ma nguon 15/12/2026: II.1 sao ke khong loc nguoi gui, III.2 mail bao cao doc thu tu
moi nguoi gui, III.21 IMAP khong kiem chung chi may chu thu.)

Dat CANH cac script kia tren VPS (/root/acb_zalo/). Khong phu thuoc acb_zalo.py — chay thu duoc o
may bat ky:  python3 test_an_toan_thu.py

BA VIEC:
1. mo_imap(cfg)            — IMAP4_SSL CO kiem chung chi (mac dinh imaplib KHONG kiem: ke dung giua
                             duong truyen lay duoc mat khau ung dung Gmail va chen thu gia).
2. duoc_phep(dia_chi, ds)  — nguoi gui co trong danh sach cho phep khong ("a@b.vn" hoac "@b.vn").
3. xac_thuc(msg)           — dong From co bi GIA khong, doc tu dong "Authentication-Results" do
                             CHINH may chu nhan thu (Gmail: mx.google.com) ghi:
                               'dat'       SPF / DKIM / DMARC dat va khop ten mien cua From
                               'khong'     may chu nhan da kiem va KHONG dat (thu gia danh)
                               'khong_ro'  khong thay ket qua cua may chu nhan tin cay
   Dong From ai cung tu ghi duoc — chi loc theo From thi ke gia danh van lot. Ket qua SPF/DKIM do
   Gmail ghi thi nguoi gui khong sua duoc: Gmail luon chen dong cua minh len TREN CUNG, nen chi doc
   dong "Authentication-Results" DAU TIEN va chi tin khi no mang ten may chu nhan.
"""
import imaplib
import re
import ssl
from email.utils import parseaddr

MAY_CHU_NHAN = ("mx.google.com",)


def mo_imap(cfg, readonly=True):
    """Ket noi hop thu, BAT BUOC kiem chung chi may chu (ten mien + chuoi chung chi)."""
    ctx = ssl.create_default_context()
    try:
        imap = imaplib.IMAP4_SSL(cfg["imap_host"], cfg["imap_port"], ssl_context=ctx, timeout=60)
    except TypeError:  # Python < 3.9 khong co tham so timeout
        imap = imaplib.IMAP4_SSL(cfg["imap_host"], cfg["imap_port"], ssl_context=ctx)
    imap.login(cfg["email_account"], cfg["email_app_password"])
    imap.select("INBOX", readonly=readonly)
    return imap


def dia_chi(gia_tri_from):
    """'Luong Tan Duc <LTDuc@savitax.vn>' -> 'ltduc@savitax.vn'. Khong doc duoc thi tra ''."""
    try:
        a = parseaddr(str(gia_tri_from or ""))[1]
    except Exception:
        a = ""
    a = a.strip().lower()
    return a if a.count("@") == 1 and " " not in a else ""


def ten_mien(dc):
    return dc.rsplit("@", 1)[1] if "@" in (dc or "") else ""


def cung_mien(a, b):
    """Khop ten mien, cho phep ten mien con (mail.savitax.vn ~ savitax.vn). Rong thi khong khop."""
    a, b = (a or "").lower().strip("."), (b or "").lower().strip(".")
    return bool(a and b) and (a == b or a.endswith("." + b) or b.endswith("." + a))


def duoc_phep(dc, danh_sach):
    """danh_sach: ['a@b.vn', '@b.vn', ...]. '@b.vn' = moi dia chi cua DUNG ten mien do (khong tinh ten mien con)."""
    dc = (dc or "").strip().lower()
    if not dc:
        return False
    for muc in danh_sach or []:
        muc = str(muc or "").strip().lower()
        if not muc:
            continue
        if muc.startswith("@"):
            if ten_mien(dc) == muc[1:]:
                return True
        elif dc == muc:
            return True
    return False


def _bo_ngoac(s):
    """Bo chu thich trong ngoac don cua header (co the long nhau) — trong do hay co dia chi lam nhieu."""
    truoc = None
    while truoc != s:
        truoc = s
        s = re.sub(r"\([^()]*\)", " ", s)
    return s


def xac_thuc(msg, may_chu=MAY_CHU_NHAN):
    """Tra 'dat' / 'khong' / 'khong_ro' cho dong From cua thu (email.message.Message)."""
    tu = dia_chi(msg.get("From"))
    mien = ten_mien(tu)
    ds = msg.get_all("Authentication-Results") or []
    if not mien or not ds:
        return "khong_ro"
    dau = _bo_ngoac(" ".join(str(ds[0]).split()))   # CHI dong dau tien — dong cua may chu nhan
    phan = [p.strip() for p in dau.split(";")]
    if not phan or phan[0].split(" ")[0].lower() not in [m.lower() for m in may_chu]:
        return "khong_ro"
    co_ket_qua = False
    for p in phan[1:]:
        m = re.match(r"(dkim|spf|dmarc)\s*=\s*([a-z]+)", p, re.I)
        if not m:
            continue
        co_ket_qua = True
        if m.group(2).lower() != "pass":
            continue
        loai = m.group(1).lower()
        thuoc = dict((k.lower(), v.strip().strip('"<>')) for k, v in re.findall(r"([a-z]+\.[a-z]+)\s*=\s*(\S+)", p, re.I))
        if loai == "dkim":
            d = thuoc.get("header.d") or ten_mien(thuoc.get("header.i", "")) or thuoc.get("header.i", "").lstrip("@")
        elif loai == "spf":
            d = ten_mien(thuoc.get("smtp.mailfrom", "")) or thuoc.get("smtp.mailfrom", "") or thuoc.get("smtp.helo", "")
        else:
            d = thuoc.get("header.from", "")
        if cung_mien(d, mien):
            return "dat"
    return "khong" if co_ket_qua else "khong_ro"


def nguoi_gui_tin_duoc(msg, danh_sach, kiem_xac_thuc=True):
    """Tra (True/False, dia chi nguoi gui, ly do). Dung cho sao ke / thu bien dong so du."""
    tu = dia_chi(msg.get("From"))
    if not duoc_phep(tu, danh_sach):
        return False, tu, "nguoi gui khong nam trong danh sach cho phep"
    if kiem_xac_thuc:
        kq = xac_thuc(msg)
        if kq != "dat":
            return False, tu, "khong qua kiem SPF/DKIM (%s) — co the la thu gia danh" % kq
    return True, tu, ""

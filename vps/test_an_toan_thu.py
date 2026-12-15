#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Bo kiem cho an_toan_thu.py — chay o may bat ky:  python3 vps/test_an_toan_thu.py"""
import email
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from an_toan_thu import dia_chi, duoc_phep, xac_thuc, nguoi_gui_tin_duoc  # noqa: E402

loi = 0


def ca(nhan, co, mong):
    global loi
    ok = co == mong
    print(("  OK  " if ok else "  SAI ") + nhan + ("" if ok else "  -> %r (mong %r)" % (co, mong)))
    if not ok:
        loi += 1


def thu(tu, *ar):
    return email.message_from_string("".join("Authentication-Results: %s\n" % a for a in ar) + "From: %s\nSubject: x\n\nnoi dung\n" % tu)


GM = ("mx.google.com; dkim=pass header.i=@savitax.vn header.s=dkim header.b=AbCd; "
      "spf=pass (google.com: domain of nv@savitax.vn designates 1.2.3.4 as permitted sender) smtp.mailfrom=nv@savitax.vn; "
      "dmarc=pass (p=NONE sp=NONE dis=NONE) header.from=savitax.vn")

print("dia_chi / duoc_phep")
ca("ten kem dia chi", dia_chi("Luong Tan Duc <LTDuc@Savitax.vn>"), "ltduc@savitax.vn")
ca("dia chi gia trong ten hien thi", dia_chi('"nv@savitax.vn" <ke.gian@gmail.com>'), "ke.gian@gmail.com")
ca("rong", dia_chi(None), "")
ca("dung dia chi", duoc_phep("mailalert@acb.com.vn", ["mailalert@acb.com.vn"]), True)
ca("dung ten mien", duoc_phep("nv@savitax.vn", ["@savitax.vn"]), True)
ca("ten mien na na", duoc_phep("nv@savitax.vn.evil.com", ["@savitax.vn"]), False)
ca("ten mien con KHONG tinh", duoc_phep("nv@x.savitax.vn", ["@savitax.vn"]), False)
ca("danh sach rong", duoc_phep("nv@savitax.vn", []), False)

print("xac_thuc")
ca("Gmail ghi dat ca ba", xac_thuc(thu("NV <nv@savitax.vn>", GM)), "dat")
ca("chi SPF dat, khop ten mien", xac_thuc(thu("nv@savitax.vn", "mx.google.com; dkim=none; spf=pass (x) smtp.mailfrom=nv@savitax.vn")), "dat")
ca("DKIM dat qua ten mien con", xac_thuc(thu("nv@savitax.vn", "mx.google.com; dkim=pass header.i=@mail.savitax.vn header.s=s")), "dat")
ca("GIA DANH: From savitax, SPF dat cho ten mien cua ke gui", xac_thuc(thu("nv@savitax.vn", "mx.google.com; spf=pass (x) smtp.mailfrom=a@evil.com; dkim=pass header.i=@evil.com; dmarc=fail header.from=savitax.vn")), "khong")
ca("GIA DANH: SPF fail", xac_thuc(thu("nv@savitax.vn", "mx.google.com; spf=fail (x) smtp.mailfrom=nv@savitax.vn")), "khong")
ca("GIA DANH: softfail", xac_thuc(thu("mailalert@acb.com.vn", "mx.google.com; spf=softfail (x) smtp.mailfrom=mailalert@acb.com.vn; dmarc=fail header.from=acb.com.vn")), "khong")
ca("ke gui TU CHEN dong ket qua gia phia duoi — chi doc dong dau cua Gmail",
   xac_thuc(thu("nv@savitax.vn", "mx.google.com; spf=fail smtp.mailfrom=nv@savitax.vn", GM)), "khong")
ca("dong dau khong phai cua may chu nhan", xac_thuc(thu("nv@savitax.vn", "evil.example; spf=pass smtp.mailfrom=nv@savitax.vn")), "khong_ro")
ca("khong co dong ket qua", xac_thuc(thu("nv@savitax.vn")), "khong_ro")
ca("dia chi gia nam trong chu thich ngoac don", xac_thuc(thu("nv@savitax.vn", "mx.google.com; spf=pass (smtp.mailfrom=nv@savitax.vn) smtp.mailfrom=a@evil.com")), "khong")
ca("dong gap nhieu hang", xac_thuc(email.message_from_string("Authentication-Results: mx.google.com;\n       dkim=pass header.i=@acb.com.vn header.s=s1;\n       spf=pass (x) smtp.mailfrom=bounce@acb.com.vn\nFrom: ACB <mailalert@acb.com.vn>\n\nx\n")), "dat")

print("nguoi_gui_tin_duoc")
ca("sao ke tu nhan vien, dat", nguoi_gui_tin_duoc(thu("nv@savitax.vn", GM), ["@savitax.vn"])[0], True)
ca("sao ke tu nguoi la, du SPF dat", nguoi_gui_tin_duoc(thu("a@gmail.com", "mx.google.com; spf=pass smtp.mailfrom=a@gmail.com; dkim=pass header.i=@gmail.com"), ["@savitax.vn"])[0], False)
ca("gia danh nhan vien", nguoi_gui_tin_duoc(thu("nv@savitax.vn", "mx.google.com; spf=fail smtp.mailfrom=nv@savitax.vn"), ["@savitax.vn"])[0], False)
ca("tat kiem xac thuc: chi con loc danh sach", nguoi_gui_tin_duoc(thu("nv@savitax.vn"), ["@savitax.vn"], kiem_xac_thuc=False)[0], True)

print("\nDAT" if not loi else "\n%d LOI" % loi)
sys.exit(1 if loi else 0)

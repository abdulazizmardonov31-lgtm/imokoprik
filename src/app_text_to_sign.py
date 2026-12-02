"""Matndan imo-ishoraga (prototip, 3D avatarsiz). Ishga tushirish: streamlit run src/app_text_to_sign.py"""
import streamlit as st
from text_to_sign import translate

st.set_page_config(page_title="ImoKo'prik", page_icon="🤟")
st.title("ImoKo‘prik — matndan imo-ishoraga (prototip)")
st.warning("Bu hozircha daktil (harfma-harf) ketma-ketlik. Tabiiy imo-ishora tarjimasi emas; "
           "alifbo va ishoralar mutaxassislar tomonidan tasdiqlanmagan.")
text = st.text_input("Matn yozing", "Salom")
if text:
    html = ""
    for s in translate(text):
        if s["type"] == "pause":
            html += "<span style='margin:0 18px'>|</span>"
        elif s["type"] == "sign":
            html += f"<b style='padding:6px;border:2px solid #1EB6E7'>{s['word']}</b>"
        else:
            bad = "" if s["known"] else "background:#fdd;"
            html += (f"<span style='display:inline-block;font-size:34px;margin:4px;padding:8px 14px;"
                     f"border:1px solid #888;border-radius:8px;{bad}'>{s['id']}</span>")
    st.markdown(html, unsafe_allow_html=True)
    st.caption("Keyingi qadam: har bir harf uchun mutaxassis tasdiqlagan rasm/animatsiya (avatar) ulanadi.")
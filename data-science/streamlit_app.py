import json
import os
import pandas as pd
import requests
import streamlit as st

st.set_page_config(page_title="Dapoer Katendjo — Data Science Dashboard", layout="wide")
st.title("Dapoer Katendjo — Dasbor Analitik & Forecasting Bisnis")

# Alamat backend resmi diatur lewat variabel KATENDJO_API_URL, bukan dari isian dasbor.
TRUSTED_API_URL = os.environ.get("KATENDJO_API_URL", "http://localhost:3500").rstrip("/")
API_URL = st.sidebar.text_input("URL Backend API", TRUSTED_API_URL).strip().rstrip("/")
# Kunci pipeline DS (sama dengan DS_INGEST_KEY di server). Tanpa kunci, backend hanya mengirim
# data publik (tanpa total pesanan), sehingga metrik omzet tidak bisa dihitung.
# Kunci hanya dikirim ke alamat backend resmi, supaya tidak bocor bila URL di sidebar diganti.
DS_KEY = os.environ.get("DS_INGEST_KEY", "")
DS_HEADERS = {"x-ds-key": DS_KEY} if DS_KEY and API_URL == TRUSTED_API_URL else {}
if DS_KEY and not DS_HEADERS:
    st.sidebar.info("Kunci DS tidak dikirim ke alamat selain KATENDJO_API_URL.")
uploaded_file = st.sidebar.file_uploader("Atau unggah file CSV ekspor", type=["csv"])

state_data = None
if uploaded_file is not None:
    df_upload = pd.read_csv(uploaded_file)
    st.subheader("Data dari Unggahan File CSV")
    st.dataframe(df_upload, use_container_width=True)
else:
    try:
        resp = requests.get(f"{API_URL}/api/v1/state", headers=DS_HEADERS, timeout=5)
        resp.raise_for_status()
        state_data = resp.json()
    except Exception as e:
        st.error(f"Gagal terhubung ke Backend API ({API_URL}): {e}")

if state_data:
    menus_df = pd.DataFrame(state_data.get("menus", []))
    orders_df = pd.DataFrame(state_data.get("orders", []))
    ings_df = pd.DataFrame(state_data.get("ingredients", []))

    cats = ["Semua"] + sorted(menus_df["category"].unique().tolist())
    sel_cat = st.sidebar.selectbox("Filter Kategori Menu", cats)
    if sel_cat != "Semua":
        menus_df = menus_df[menus_df["category"] == sel_cat]

    c1, c2, c3 = st.columns(3)
    c1.metric("Total Menu Ditampilkan", len(menus_df))
    c2.metric("Total Transaksi", len(orders_df))
    if "total" in orders_df.columns:
        c3.metric("Total Omzet", f"Rp {int(orders_df['total'].sum()):,}".replace(",", "."))
    else:
        c3.metric("Total Omzet", "-")
        st.sidebar.warning("Isi variabel DS_INGEST_KEY agar data omzet bisa dibaca dari backend.")

    st.subheader("Penjualan Menu Terlaris")
    top_menus = menus_df.sort_values("soldCount", ascending=False).head(10)
    st.bar_chart(top_menus.set_index("name")["soldCount"])

    st.subheader("Prediksi Data Science (Terintegrasi ke Web)")
    try:
        # Prediksi hanya bisa dibaca staf atau pemegang kunci DS.
        pred_raw = requests.get(f"{API_URL}/api/v1/analytics/predictions", headers=DS_HEADERS, timeout=5)
        pred_raw.raise_for_status()
        pred_resp = pred_raw.json()
        pred_data = pred_resp.get("data", {})
        st.caption(f"Model: {pred_data.get('modelVersion')} · Generated: {pred_data.get('generatedAt')}")
        st.dataframe(pd.DataFrame(pred_data.get("demandForecast", [])), use_container_width=True)
    except Exception as e:
        st.warning(f"Belum ada prediksi tersimpan: {e}")

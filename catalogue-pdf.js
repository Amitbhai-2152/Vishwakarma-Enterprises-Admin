/* Read-only product catalogue PDF export.
   Uses the browser print engine, so no paid API or PDF service is required.
   The user can choose "Save as PDF" in the browser print destination. */
(function () {
  "use strict";

  const button = document.getElementById("downloadCataloguePdfBtn");
  if (!button) return;

  const categoryLabels = {
    plumbing: "Plumbing Pipes & Fittings",
    water: "Water Storage",
    pumps: "Pumps & Motors",
    sanitary: "Sanitaryware",
    bathroom: "Bathroom Fittings",
    valves: "Valves & Taps",
    hardware: "Hardware & Parts",
    electrical: "Electrical",
    irrigation: "Agriculture & Irrigation",
    adhesives: "Adhesives & Sealants",
    other: "Other"
  };
  const categoryOrder = Object.keys(categoryLabels);
  const unitLabels = {
    piece: "Piece / पीस",
    meter: "Meter / मीटर",
    kg: "Kg / किलोग्राम",
    litre: "Litre / लीटर",
    box: "Box / बॉक्स"
  };

  function showMessage(message) {
    const toast = document.getElementById("toast");
    if (toast) {
      toast.textContent = message;
      toast.classList.add("show");
      window.clearTimeout(window.__cataloguePdfToastTimer);
      window.__cataloguePdfToastTimer = window.setTimeout(function () {
        toast.classList.remove("show");
      }, 4000);
    } else {
      window.alert(message);
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  }

  function plainText(value) {
    if (value == null) return "";
    if (Array.isArray(value)) return value.map(plainText).filter(Boolean).join(", ");
    if (typeof value === "object") {
      return Object.keys(value).map(function (key) {
        return plainText(value[key]);
      }).filter(Boolean).join(", ");
    }
    return String(value).trim();
  }

  function formatPrice(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return "";
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2
    }).format(amount);
  }

  function safeImageSource(value) {
    const source = String(value || "").trim();
    if (!source) return "";
    if (/^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(source)) return source;
    try {
      const parsed = new URL(source, window.location.href);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
    } catch (_) {}
    return "";
  }

  function listValues(value) {
    if (Array.isArray(value)) return value.map(plainText).filter(Boolean);
    if (typeof value === "string") {
      return value.split(/\r?\n/).map(function (item) { return item.trim(); }).filter(Boolean);
    }
    return [];
  }

  function renderList(title, values, className) {
    const items = listValues(values);
    if (!items.length) return "";
    return '<div class="' + className + '"><h4>' + escapeHtml(title) + '</h4><ul>' +
      items.map(function (item) { return "<li>" + escapeHtml(item) + "</li>"; }).join("") +
      "</ul></div>";
  }

  function renderSizes(value) {
    if (!value || (Array.isArray(value) && !value.length)) return "";
    const entries = Array.isArray(value) ? value : [value];
    const chips = entries.map(function (entry) {
      if (entry && typeof entry === "object") {
        const name = plainText(entry.name || entry.size || entry.label);
        const price = formatPrice(entry.mrp);
        if (!name && !price) return "";
        return '<span class="chip">' + escapeHtml(name || "Size") +
          (price ? ' <b>' + escapeHtml(price) + "</b>" : "") + "</span>";
      }
      const label = plainText(entry);
      return label ? '<span class="chip">' + escapeHtml(label) + "</span>" : "";
    }).filter(Boolean);
    if (!chips.length) return "";
    return '<div class="detail-block"><h4>Sizes / Variants</h4><div class="chips">' + chips.join("") + "</div></div>";
  }

  function renderSpecifications(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return "";
    const groups = [];
    ["en", "hi"].forEach(function (language) {
      const source = value[language];
      if (source && typeof source === "object" && !Array.isArray(source)) {
        const entries = Object.keys(source).map(function (key) {
          const val = plainText(source[key]);
          return val ? '<div class="spec-row"><span>' + escapeHtml(key) +
            '</span><strong>' + escapeHtml(val) + "</strong></div>" : "";
        }).filter(Boolean);
        if (entries.length) {
          groups.push('<div class="spec-group"><h4>' +
            (language === "hi" ? "विशेष विवरण" : "Specifications") +
            "</h4>" + entries.join("") + "</div>");
        }
      }
    });
    if (!groups.length) {
      const entries = Object.keys(value).map(function (key) {
        const val = plainText(value[key]);
        return val ? '<div class="spec-row"><span>' + escapeHtml(key) +
          '</span><strong>' + escapeHtml(val) + "</strong></div>" : "";
      }).filter(Boolean);
      if (entries.length) groups.push('<div class="spec-group"><h4>Specifications</h4>' + entries.join("") + "</div>");
    }
    return groups.length ? '<div class="detail-block">' + groups.join("") + "</div>" : "";
  }

  function renderProduct(product, index) {
    const nameEn = plainText(product && product.name && product.name.en);
    const nameHi = plainText(product && product.name && product.name.hi);
    const title = nameEn || nameHi || plainText(product && product.id) || ("Product " + (index + 1));
    const image = safeImageSource(product && product.image);
    const brand = plainText(product && product.brand);
    const category = categoryLabels[String(product && product.category || "").toLowerCase()] ||
      plainText(product && product.category) || "Other";
    const mrp = formatPrice(product && product.mrp);
    const unit = unitLabels[String(product && product.unit || "").toLowerCase()] ||
      plainText(product && product.unit);
    const descriptionEn = plainText(product && product.description && product.description.en);
    const descriptionHi = plainText(product && product.description && product.description.hi);
    const features = product && product.features || {};
    const photo = image
      ? '<div class="product-photo"><img src="' + escapeHtml(image) + '" alt="' + escapeHtml(title) +
        '"><span class="no-photo" hidden>Image unavailable</span></div>'
      : '<div class="product-photo no-photo-box">No image</div>';
    const description = (descriptionEn || descriptionHi)
      ? '<div class="detail-block descriptions">' +
        (descriptionEn ? '<p><b>Description:</b> ' + escapeHtml(descriptionEn) + "</p>" : "") +
        (descriptionHi ? '<p lang="hi"><b>विवरण:</b> ' + escapeHtml(descriptionHi) + "</p>" : "") +
        "</div>" : "";
    const featureMarkup =
      renderList("Key Features", features.en, "feature-block") +
      renderList("मुख्य विशेषताएँ", features.hi, "feature-block");
    const sizeMarkup = renderSizes(product && product.sizes);
    const specificationMarkup = renderSpecifications(product && product.specifications);
    const priceMarkup = mrp
      ? '<div class="price-line"><span>MRP</span><strong>' + escapeHtml(mrp) +
        (unit ? '<small> / ' + escapeHtml(unit) + "</small>" : "") + "</strong></div>"
      : "";

    return '<article class="product-card">' +
      '<div class="product-top">' + photo +
      '<div class="product-identity">' +
      '<div class="product-kicker"><span>' + escapeHtml(category) + '</span><span>' +
      escapeHtml(plainText(product && product.id)) + "</span></div>" +
      '<h3>' + escapeHtml(title) + "</h3>" +
      (nameEn && nameHi ? '<div class="name-hi" lang="hi">' + escapeHtml(nameHi) + "</div>" :
        (nameHi && !nameEn ? '<div class="name-hi" lang="hi">' + escapeHtml(nameHi) + "</div>" : "")) +
      (brand ? '<div class="brand-line">Brand: ' + escapeHtml(brand) + "</div>" : "") +
      priceMarkup +
      "</div></div>" +
      description +
      sizeMarkup +
      featureMarkup +
      specificationMarkup +
      "</article>";
  }

  function buildCatalogueHtml(items) {
    const grouped = new Map();
    items.forEach(function (product) {
      const key = String(product && product.category || "other").toLowerCase();
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(product);
    });

    const keys = Array.from(grouped.keys()).sort(function (a, b) {
      const ai = categoryOrder.indexOf(a);
      const bi = categoryOrder.indexOf(b);
      if (ai < 0 && bi < 0) return a.localeCompare(b);
      if (ai < 0) return 1;
      if (bi < 0) return -1;
      return ai - bi;
    });

    let productIndex = 0;
    const sections = keys.map(function (key) {
      const group = grouped.get(key);
      const label = categoryLabels[key] || key;
      const cards = group.map(function (product) {
        const card = renderProduct(product || {}, productIndex);
        productIndex += 1;
        return card;
      }).join("");
      return '<section class="category-section"><div class="category-heading"><h2>' +
        escapeHtml(label) + '</h2><span>' + group.length + (group.length === 1 ? " product" : " products") +
        "</span></div>" + cards + "</section>";
    }).join("");

    const generated = new Intl.DateTimeFormat("en-IN", {
      day: "2-digit", month: "long", year: "numeric"
    }).format(new Date());

    const css = [
      "@page{size:A4 portrait;margin:12mm 10mm 14mm}",
      "*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
      "html{background:#eef1f5}",
      "body{margin:0;color:#202a36;background:#eef1f5;font-family:'Nirmala UI','Noto Sans Devanagari',Mangal,Arial,sans-serif;font-size:10pt;line-height:1.45}",
      ".screen-toolbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;padding:12px;background:#18212b;color:#fff;font-family:Arial,sans-serif}",
      ".screen-toolbar p{margin:0;font-size:13px;color:#e5e7eb}",
      ".screen-toolbar button{border:0;border-radius:8px;padding:10px 15px;font-weight:700;cursor:pointer;background:#fff;color:#202a36}",
      ".screen-toolbar button.primary{background:#c62828;color:#fff}",
      ".catalogue{width:190mm;max-width:calc(100% - 32px);margin:24px auto;background:#fff;padding:10mm;box-shadow:0 12px 40px rgba(20,30,45,.12)}",
      ".cover{display:flex;align-items:center;justify-content:space-between;gap:16px;border-bottom:3px solid #c62828;padding-bottom:16px}",
      ".brand-lockup{display:flex;align-items:center;gap:12px;min-width:0}",
      ".brand-mark{width:48px;height:48px;flex:none;display:grid;place-items:center;border-radius:12px;background:#c62828;color:#fff;font:800 19px Arial,sans-serif;letter-spacing:-1px}",
      ".brand-name{font-size:17pt;font-weight:800;line-height:1.2;color:#17212c}",
      ".brand-sub{font-size:8.5pt;color:#707b89;margin-top:3px}",
      ".cover-right{text-align:right;flex:none}",
      ".cover-right strong{display:block;font-size:14pt;letter-spacing:.05em;color:#c62828}",
      ".cover-right span{display:block;margin-top:4px;color:#697586;font-size:8.5pt}",
      ".catalogue-summary{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:14px 0 19px;padding:11px 13px;background:#f6f7f9;border:1px solid #e8ebef;border-radius:9px;color:#596575;font-size:9pt}",
      ".catalogue-summary strong{color:#202a36}",
      ".category-section{margin:14px 0 18px}",
      ".category-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 11px;padding:8px 11px;border-left:4px solid #c62828;background:#fff4f4;break-after:avoid;page-break-after:avoid}",
      ".category-heading h2{margin:0;font-size:12pt;color:#252f3b}",
      ".category-heading span{font-size:8pt;color:#697586;white-space:nowrap}",
      ".product-card{display:inline-block;vertical-align:top;width:calc(50% - 7px);margin:0 10px 12px 0;padding:10px;border:1px solid #e2e6eb;border-radius:9px;background:#fff;break-inside:avoid;page-break-inside:avoid;overflow:hidden}",
      ".product-card:nth-of-type(2n){margin-right:0}",
      ".product-top{display:flex;align-items:flex-start;gap:10px;min-width:0}",
      ".product-photo{width:76px;height:76px;flex:0 0 76px;display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid #edf0f3;border-radius:7px;background:#f7f8fa;color:#98a1ad;font-size:8pt;text-align:center}",
      ".product-photo img{display:block;width:100%;height:100%;object-fit:contain}",
      ".no-photo-box{padding:6px}",
      ".no-photo{color:#98a1ad;font-size:8pt}",
      ".product-identity{min-width:0;flex:1}",
      ".product-kicker{display:flex;justify-content:space-between;gap:8px;color:#7a8491;font-size:7.2pt;text-transform:uppercase;letter-spacing:.035em}",
      ".product-identity h3{margin:5px 0 2px;font-size:11pt;line-height:1.25;color:#202a36;overflow-wrap:anywhere}",
      ".name-hi{font-size:9pt;color:#4d5866;line-height:1.35}",
      ".brand-line{margin-top:4px;color:#697586;font-size:8pt}",
      ".price-line{display:flex;align-items:baseline;gap:7px;margin-top:6px;color:#c62828;font-size:8pt}",
      ".price-line strong{font-size:10pt}",
      ".price-line small{font-size:7.5pt;color:#697586;font-weight:400}",
      ".detail-block{margin-top:8px;padding-top:7px;border-top:1px solid #edf0f3}",
      ".descriptions p{margin:0 0 5px;color:#4c5664;font-size:8pt;white-space:pre-line;overflow-wrap:anywhere}",
      ".descriptions p:last-child{margin-bottom:0}",
      ".detail-block h4,.feature-block h4{margin:0 0 4px;color:#657080;font-size:7.5pt;text-transform:uppercase;letter-spacing:.04em}",
      ".chips{display:flex;flex-wrap:wrap;gap:4px}",
      ".chip{display:inline-block;padding:3px 6px;border-radius:5px;background:#f3f5f7;color:#4d5866;font-size:7.5pt}",
      ".chip b{color:#c62828;font-weight:700}",
      ".feature-block{margin-top:7px}",
      ".feature-block ul{margin:0;padding-left:16px;color:#4c5664;font-size:7.8pt}",
      ".feature-block li{margin:1px 0;overflow-wrap:anywhere}",
      ".spec-group{margin-top:6px}",
      ".spec-row{display:flex;justify-content:space-between;gap:8px;padding:2px 0;border-bottom:1px dotted #e8ebef;font-size:7.5pt}",
      ".spec-row span{color:#697586}",
      ".spec-row strong{text-align:right;color:#374151;font-weight:600;overflow-wrap:anywhere}",
      ".catalogue-end{margin-top:18px;padding-top:10px;border-top:1px solid #e5e7eb;text-align:center;color:#87909c;font-size:8pt}",
      "@media screen and (max-width:760px){.catalogue{width:auto;max-width:calc(100% - 20px);padding:18px}.cover{align-items:flex-start;flex-direction:column}.cover-right{text-align:left}.product-card{width:100%;margin-right:0}.screen-toolbar{position:static}}",
      "@media print{html,body{background:#fff}.screen-toolbar{display:none!important}.catalogue{width:auto;max-width:none;margin:0;padding:0;box-shadow:none}.product-card{width:calc(50% - 7px)}.product-card:nth-of-type(2n){margin-right:0}.catalogue-end{break-inside:avoid}}"
    ].join("\n");

    return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Vishwakarma Enterprises - Product Catalogue</title>' +
      '<link rel="preconnect" href="https://fonts.googleapis.com">' +
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
      '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700;800&family=Poppins:wght@400;500;600;700;800&display=swap" rel="stylesheet">' +
      "<style>" + css + "</style></head><body>" +
      '<div class="screen-toolbar"><button type="button" class="primary" id="printCatalogueBtn">Print / Save as PDF</button>' +
      '<button type="button" id="closeCatalogueBtn">Close</button>' +
      '<p id="catalogueStatus">Preparing product images… In the print window, choose “Save as PDF”.</p></div>' +
      '<main class="catalogue"><header class="cover"><div class="brand-lockup">' +
      '<div class="brand-mark">VE</div><div><div class="brand-name">Vishwakarma Enterprises</div>' +
      '<div class="brand-sub">Product Catalogue</div></div></div>' +
      '<div class="cover-right"><strong>PRODUCT CATALOGUE</strong><span>Generated ' + escapeHtml(generated) + "</span></div></header>" +
      '<div class="catalogue-summary"><span><strong>' + items.length + '</strong> products included</span>' +
      '<span><strong>' + keys.length + '</strong> categories</span>' +
      '<span>Complete catalogue · English & Hindi details where available</span></div>' +
      sections +
      '<div class="catalogue-end">Vishwakarma Enterprises · Product information is reproduced from the current admin catalogue.</div>' +
      "</main></body></html>";
  }

  function waitForImages(printWindow) {
    const doc = printWindow.document;
    const images = Array.from(doc.images);
    const waits = images.map(function (img) {
      return new Promise(function (resolve) {
        function finish() {
          if (!img.naturalWidth) {
            img.style.display = "none";
            const placeholder = img.parentElement && img.parentElement.querySelector(".no-photo");
            if (placeholder) placeholder.hidden = false;
          }
          resolve();
        }
        if (img.complete) {
          finish();
        } else {
          img.addEventListener("load", finish, { once: true });
          img.addEventListener("error", finish, { once: true });
        }
      });
    });
    return Promise.race([
      Promise.all(waits),
      new Promise(function (resolve) { printWindow.setTimeout(resolve, 12000); })
    ]);
  }

  button.addEventListener("click", function () {
    const catalogue = typeof products !== "undefined" && Array.isArray(products) ? products.slice() : [];
    if (!catalogue.length) {
      showMessage("The catalogue is empty or still loading. Please try again in a moment.");
      return;
    }

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showMessage("The PDF window was blocked. Allow pop-ups for this admin website and try again.");
      return;
    }

    try {
      printWindow.document.open();
      printWindow.document.write(buildCatalogueHtml(catalogue));
      printWindow.document.close();
    } catch (error) {
      printWindow.close();
      showMessage("Could not prepare the product catalogue. Please try again.");
      return;
    }

    const doc = printWindow.document;
    const status = doc.getElementById("catalogueStatus");
    const printButton = doc.getElementById("printCatalogueBtn");
    const closeButton = doc.getElementById("closeCatalogueBtn");

    printButton.addEventListener("click", function () {
      printWindow.focus();
      printWindow.print();
    });
    closeButton.addEventListener("click", function () {
      printWindow.close();
    });
    printWindow.addEventListener("afterprint", function () {
      if (status) status.textContent = "Print dialog closed. You can print again or close this tab.";
    });

    async function preparePrint() {
      await waitForImages(printWindow);
      if (doc.fonts && doc.fonts.ready) {
        await Promise.race([
          doc.fonts.ready,
          new Promise(function (resolve) { printWindow.setTimeout(resolve, 2500); })
        ]);
      }
      if (printWindow.closed) return;
      if (status) status.textContent = "Catalogue ready. Choose “Save as PDF” as the print destination.";
      printWindow.focus();
      printWindow.setTimeout(function () {
        if (!printWindow.closed) {
          try { printWindow.print(); } catch (_) {}
        }
      }, 350);
    }

    if (doc.readyState === "complete") {
      preparePrint();
    } else {
      printWindow.addEventListener("load", preparePrint, { once: true });
    }
  });
})();
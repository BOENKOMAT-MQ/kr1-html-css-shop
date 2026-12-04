/* ==========================================================
   ShopProject — данные и учебные функции (контрольная работа №4)
   Содержание:
   1. Базовые типы данных: строки, числа, логические значения, объект
   2. Функции: formatPrice, calculateDiscount, getProductStatus, getShortDescription
   3. Адаптивные изображения (picture / srcset)
   4. Вывод результатов в консоль браузера
   Подключается с defer ПЕРЕД main.js.
   ========================================================== */

/* ---------- 1. Типы данных ---------- */

const shopName = 'ShopProject';            // строка (string)
const currency = 'руб.';                   // строка (string)
const freeDeliveryFrom = 100000;           // число (number)
const isShopOpen = true;                   // логическое значение (boolean)

/* Объект товара: строки, числа и логические значения в свойствах */
const demoProduct = {
  id: 'iphone-15',
  name: 'iPhone 15',
  category: 'iPhone',
  price: 75000,
  oldPrice: 89990,
  inStock: true,
  isNew: false
};

/* ---------- 2. Функции ---------- */

/* Форматирование цены: 75000 -> «75 000 руб.» */
function formatPrice(price) {
  if (typeof price !== 'number' || Number.isNaN(price)) {
    return 'Цена не указана';
  }
  return price.toLocaleString('ru-RU') + ' ' + currency;
}

/* Расчёт скидки в процентах. Арифметика: -, /, *; сравнение: <=; логика: || */
function calculateDiscount(oldPrice, price) {
  if (!oldPrice || oldPrice <= price) {
    return 0;
  }
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

/* Статус товара. Сравнение: >, ===; логика: &&, ||, ! */
function getProductStatus(product) {
  const discount = calculateDiscount(product.oldPrice, product.price);
  const hasDiscount = discount > 0;

  if (!product.inStock) {
    return 'Под заказ';
  }
  if (product.inStock && hasDiscount) {
    return 'Скидка ' + discount + '%';
  }
  if (product.isNew || product.category === 'Новинки') {
    return 'Новинка';
  }
  return 'В наличии';
}

/* Краткое описание в одну строку */
function getShortDescription(product) {
  const delivery = product.price >= freeDeliveryFrom
    ? 'бесплатная доставка'
    : 'доставка от 500 ' + currency.replace('.', '');
  return product.name + ' (' + product.category + ') — ' +
    formatPrice(product.price) + ', ' + getProductStatus(product).toLowerCase() +
    ', ' + delivery + '.';
}

/* Приводим запись из js/products.js к формату учебного объекта товара */
function toShopItem(product) {
  const availability = product.specs.find((spec) => spec[0] === 'Наличие');
  return {
    id: product.id,
    name: product.name,
    category: product.catName,
    price: product.price,
    oldPrice: product.old,
    inStock: !availability || availability[1] === 'В наличии',
    isNew: Boolean(product.badge && product.badge[1] === 'new')
  };
}

/* ---------- 3. Адаптивные изображения ---------- */

/* Размеры исходников и готовые уменьшенные копии (jpg + webp) */
const IMAGE_META = {
  'images/phone1.jpg':       { w: 1200, h: 1681, base: 'images/phone1', widths: [480, 800] },
  'images/image 2.jpg':      { w: 2000, h: 1500, base: 'images/iphone-15', widths: [480, 800] },
  'images/image 3.jpg':      { w: 2000, h: 1500, base: 'images/iphone-18-duo', widths: [480, 800] },
  'images/macbook-pro.svg':  { w: 800, h: 460 },
  'images/macbook-air.svg':  { w: 800, h: 460 },
  'images/imac.svg':         { w: 760, h: 620 },
  'images/ipad.svg':         { w: 720, h: 530 },
  'images/watch.svg':        { w: 400, h: 570 },
  'images/airpods.svg':      { w: 640, h: 470 }
};

function escapeAttr(text) {
  return String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/* Возвращает HTML <picture> с webp/jpg srcset, width/height и sizes */
function pictureHtml(src, alt, options) {
  const opts = options || {};
  const meta = IMAGE_META[src];
  const cls = opts.className ? ' class="' + opts.className + '"' : '';
  const id = opts.id ? ' id="' + opts.id + '"' : '';
  const loading = opts.eager ? ' fetchpriority="high"' : ' loading="lazy"';
  const size = meta ? ' width="' + meta.w + '" height="' + meta.h + '"' : '';
  const safeAlt = escapeAttr(alt);

  if (!meta || !meta.base) {
    return '<img' + cls + id + ' src="' + encodeURI(src) + '"' + size + ' alt="' + safeAlt + '"' + loading + ' decoding="async">';
  }

  const sizes = escapeAttr(opts.sizes || '100vw');
  const set = (ext) => meta.widths.map((w) => encodeURI(meta.base) + '-' + w + '.' + ext + ' ' + w + 'w').join(', ');
  const fallback = encodeURI(meta.base) + '-' + meta.widths[meta.widths.length - 1] + '.jpg';
  return '<picture>' +
    '<source type="image/webp" srcset="' + set('webp') + '" sizes="' + sizes + '">' +
    '<img' + cls + id + ' src="' + fallback + '" srcset="' + set('jpg') + '" sizes="' + sizes + '"' +
    size + ' alt="' + safeAlt + '"' + loading + ' decoding="async">' +
    '</picture>';
}

/* ---------- 4. Вывод в консоль ---------- */

function runShopDemo() {
  console.group('%c' + shopName + ' — КР №4: JavaScript', 'font-weight:bold');

  console.log('Типы данных:', {
    shopName: typeof shopName,
    freeDeliveryFrom: typeof freeDeliveryFrom,
    isShopOpen: typeof isShopOpen,
    demoProduct: typeof demoProduct
  });
  console.log('Объект товара:', demoProduct);

  console.log('Арифметические операторы:', {
    'старая цена - новая цена': demoProduct.oldPrice - demoProduct.price,
    'цена * 2': demoProduct.price * 2,
    'цена / 12 (рассрочка)': Math.round(demoProduct.price / 12),
    'цена % 1000': demoProduct.price % 1000
  });
  console.log('Операторы сравнения:', {
    'цена > 50000': demoProduct.price > 50000,
    'цена <= 50000': demoProduct.price <= 50000,
    'категория === "iPhone"': demoProduct.category === 'iPhone',
    'категория !== "Mac"': demoProduct.category !== 'Mac'
  });
  console.log('Логические операторы:', {
    'inStock && !isNew': demoProduct.inStock && !demoProduct.isNew,
    'isNew || oldPrice > price': demoProduct.isNew || demoProduct.oldPrice > demoProduct.price,
    '!inStock': !demoProduct.inStock
  });

  console.log('formatPrice(demoProduct.price):', formatPrice(demoProduct.price));
  console.log('calculateDiscount(89990, 75000):', calculateDiscount(demoProduct.oldPrice, demoProduct.price) + '%');
  console.log('getProductStatus(demoProduct):', getProductStatus(demoProduct));
  console.log('getShortDescription(demoProduct):', getShortDescription(demoProduct));

  if (Array.isArray(window.PRODUCTS)) {
    console.table(window.PRODUCTS.map((product) => {
      const item = toShopItem(product);
      return {
        Товар: item.name,
        Цена: formatPrice(item.price),
        'Скидка, %': calculateDiscount(item.oldPrice, item.price),
        Статус: getProductStatus(item),
        Описание: getShortDescription(item)
      };
    }));
  }

  console.groupEnd();
}

runShopDemo();
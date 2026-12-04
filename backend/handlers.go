package main

import (
 "encoding/json"
 "errors"
 "net/http"
 "net/mail"
 "sort"
 "strconv"
 "strings"
)

type API struct {
 store    *Store
 sessions *Sessions
}

func NewAPI(store *Store) *API {
 return &API{store: store, sessions: NewSessions()}
}

// Routes регистрирует все маршруты (нужен Go 1.22+ для "METHOD /path/{id}").
func (a *API) Routes(mux *http.ServeMux) {
 mux.HandleFunc("GET /api/products", a.listProducts)
 mux.HandleFunc("GET /api/products/{id}", a.getProduct)

 mux.HandleFunc("POST /api/auth/register", a.register)
 mux.HandleFunc("POST /api/auth/login", a.login)
 mux.HandleFunc("POST /api/auth/logout", a.logout)

 mux.HandleFunc("GET /api/me", a.requireAuth(a.getMe))
 mux.HandleFunc("PATCH /api/me", a.requireAuth(a.updateMe))

 mux.HandleFunc("GET /api/favorites", a.requireAuth(a.listFavorites))
 mux.HandleFunc("PUT /api/favorites/{id}", a.requireAuth(a.addFavorite))
 mux.HandleFunc("DELETE /api/favorites/{id}", a.requireAuth(a.removeFavorite))

 mux.HandleFunc("POST /api/orders", a.createOrder) // можно и гостю
 mux.HandleFunc("GET /api/orders", a.requireAuth(a.listOrders))
}

/* ---------- Помощники ---------- */

func writeJSON(w http.ResponseWriter, status int, v any) {
 w.Header().Set("Content-Type", "application/json; charset=utf-8")
 w.WriteHeader(status)
 _ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
 writeJSON(w, status, map[string]string{"error": msg})
}

func readJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
 r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
 if err := json.NewDecoder(r.Body).Decode(dst); err != nil {
  writeError(w, http.StatusBadRequest, "Некорректный JSON.")
  return false
 }
 return true
}

func validEmail(email string) bool {
 addr, err := mail.ParseAddress(email)
 return err == nil && addr.Address == email
}

func bearerToken(r *http.Request) string {
 h := r.Header.Get("Authorization")
 token := strings.TrimPrefix(h, "Bearer ")
 if token == h {
  return ""
 }
 return token
}

func (a *API) currentUser(r *http.Request) (User, bool) {
 token := bearerToken(r)
 if token == "" {
  return User{}, false
 }
 id, ok := a.sessions.Get(token)
 if !ok {
  return User{}, false
 }
 return a.store.UserByID(id)
}

func (a *API) requireAuth(next func(http.ResponseWriter, *http.Request, User)) http.HandlerFunc {
 return func(w http.ResponseWriter, r *http.Request) {
  u, ok := a.currentUser(r)
  if !ok {
   writeError(w, http.StatusUnauthorized, "Нужно войти в аккаунт.")
   return
  }
  next(w, r, u)
 }
}

type publicUser struct {
 ID    string `json:"id"`
 Name  string `json:"name"`
 Email string `json:"email"`
 Phone string `json:"phone"`
 City  string `json:"city"`
}

func toPublic(u User) publicUser {
 return publicUser{ID: u.ID, Name: u.Name, Email: u.Email, Phone: u.Phone, City: u.City}
}

/* ---------- Товары ---------- */

// GET /api/products?cat=iphone&min=1000&max=200000&sort=asc|desc&q=macbook
func (a *API) listProducts(w http.ResponseWriter, r *http.Request) {
 q := r.URL.Query()
 cat := q.Get("cat")
 search := strings.ToLower(strings.TrimSpace(q.Get("q")))
 from, errFrom := strconv.Atoi(q.Get("min"))
 to, errTo := strconv.Atoi(q.Get("max"))

 list := []Product{}
 for _, p := range a.store.Products() {
  if cat != "" && p.Cat != cat {
   continue
  }
  if errFrom == nil && p.Price < from {
   continue
  }
  if errTo == nil && p.Price > to {
   continue
  }
  if search != "" && !strings.Contains(strings.ToLower(p.Name), search) {
   continue
  }
  list = append(list, p)
 }

 switch q.Get("sort") {
 case "asc":
  sort.SliceStable(list, func(i, j int) bool { return list[i].Price < list[j].Price })
 case "desc":
  sort.SliceStable(list, func(i, j int) bool { return list[i].Price > list[j].Price })
 }
 writeJSON(w, http.StatusOK, list)
}

func (a *API) getProduct(w http.ResponseWriter, r *http.Request) {
 p, ok := a.store.Product(r.PathValue("id"))
 if !ok {
  writeError(w, http.StatusNotFound, "Товар не найден.")
  return
 }
 writeJSON(w, http.StatusOK, p)
}

/* ---------- Авторизация ---------- */

type


ntials struct {
 Name     string `json:"name"`
 Email    string `json:"email"`
 Password string `json:"password"`
}

func (a *API) register(w http.ResponseWriter, r *http.Request) {
 var in credentials
 if !readJSON(w, r, &in) {
  return
 }
 name := strings.TrimSpace(in.Name)
 email := normalizeEmail(in.Email)
 switch {
 case len([]rune(name)) < 2:
  writeError(w, http.StatusBadRequest, "Имя должно быть не короче 2 символов.")
  return
 case !validEmail(email):
  writeError(w, http.StatusBadRequest, "Введите корректный e-mail.")
  return
 case len(in.Password) < 6:
  writeError(w, http.StatusBadRequest, "Пароль должен быть не короче 6 символов.")
  return
 }

 u, err := a.store.CreateUser(name, email, in.Password)
 if errors.Is(err, ErrEmailTaken) {
  writeError(w, http.StatusConflict, "Пользователь с таким e-mail уже зарегистрирован.")
  return
 }
 if err != nil {
  writeError(w, http.StatusInternalServerError, "Не удалось сохранить пользователя.")
  return
 }
 writeJSON(w, http.StatusCreated, map[string]any{
  "token": a.sessions.Create(u.ID),
  "user":  toPublic(u),
 })
}

func (a *API) login(w http.ResponseWriter, r *http.Request) {
 var in credentials
 if !readJSON(w, r, &in) {
  return
 }
 u, ok := a.store.UserByEmail(normalizeEmail(in.Email))
 if !ok || !checkPassword(u, in.Password) {
  writeError(w, http.StatusUnauthorized, "Неверный e-mail или пароль.")
  return
 }
 writeJSON(w, http.StatusOK, map[string]any{
  "token": a.sessions.Create(u.ID),
  "user":  toPublic(u),
 })
}

func (a *API) logout(w http.ResponseWriter, r *http.Request) {
 if token := bearerToken(r); token != "" {
  a.sessions.Delete(token)
 }
 w.WriteHeader(http.StatusNoContent)
}

/* ---------- Профиль ---------- */

func (a *API) getMe(w http.ResponseWriter, _ *http.Request, u User) {
 writeJSON(w, http.StatusOK, toPublic(u))
}

func (a *API) updateMe(w http.ResponseWriter, r *http.Request, u User) {
 var in struct {
  Name  *string `json:"name"`
  Phone *string `json:"phone"`
  City  *string `json:"city"`
 }
 if !readJSON(w, r, &in) {
  return
 }
 if in.Name != nil {
  trimmed := strings.TrimSpace(*in.Name)
  if len([]rune(trimmed)) < 2 {
   writeError(w, http.StatusBadRequest, "Имя должно быть не короче 2 символов.")
   return
  }
  in.Name = &trimmed
 }
 updated, err := a.store.UpdateUser(u.ID, in.Name, in.Phone, in.City)
 if err != nil {
  writeError(w, http.StatusInternalServerError, "Не удалось сохранить профиль.")
  return
 }
 writeJSON(w, http.StatusOK, toPublic(updated))
}

/* ---------- Избранное ---------- */

func (a *API) listFavorites(w http.ResponseWriter, _ *http.Request, u User) {
 writeJSON(w, http.StatusOK, a.store.Favorites(u.ID))
}

func (a *API) addFavorite(w http.ResponseWriter, r *http.Request, u User) {
 id := r.PathValue("id")
 if _, ok := a.store.Product(id); !ok {
  writeError(w, http.StatusNotFound, "Товар не найден.")
  return
 }
 if err := a.store.SetFavorite(u.ID, id, true); err != nil {
  writeError(w, http.StatusInternalServerError, "Не удалось сохранить избранное.")
  return
 }
 writeJSON(w, http.StatusOK, a.store.Favorites(u.ID))
}

func (a *API) removeFavorite(w http.ResponseWriter, r *http.Request, u User) {
 if err := a.store.SetFavorite(u.ID, r.PathValue("id"), false); err != nil {
  writeError(w, http.StatusInternalServerError, "Не удалось сохранить избранное.")
  return
 }
 writeJSON(w, http.StatusOK, a.store.Favorites(u.ID))
}

/* ---------- Заявки ---------- */

func (a *API) createOrder(w http.ResponseWriter, r *http.Request) {
 var in struct {
  ProductID string `json:"productId"`
  Product   string `json:"product"` // название, если productId не передан
  Name      string `json:"name"`
  Email     string `json:"email"`
  Phone     string `json:"phone"`
  Topic     string `json:"topic"`
  Comment   string `json:"comment"`
  Agree     bool   `json:"agree"`
 }
 if !readJSON(w, r, &in) {
  return
 }

 name := strings.TrimSpace(in.Name)
 email := normalizeEmail(in.Email)
 phone := strings.TrimSpace(in.Phone)
 switch {
 case len([]rune(name)) < 2:
  writeError(w, http.StatusBadRequest, "Введите имя (мин


имум 2 символа).")
  return
 case !validEmail(email):
  writeError(w, http.StatusBadRequest, "Введите корректный e-mail.")
  return
 case len(phone) < 6:
  writeError(w, http.StatusBadRequest, "Введите телефон.")
  return
 case !in.Agree:
  writeError(w, http.StatusBadRequest, "Нужно согласие на обработку данных.")
  return
 }

 product := strings.TrimSpace(in.Product)
 if in.ProductID != "" {
  p, ok := a.store.Product(in.ProductID)
  if !ok {
   writeError(w, http.StatusBadRequest, "Такого товара нет в каталоге.")
   return
  }
  product = p.Name
 }

 order := Order{
  Product: product,
  Name:    name,
  Email:   email,
  Phone:   phone,
  Topic:   strings.TrimSpace(in.Topic),
  Comment: strings.TrimSpace(in.Comment),
 }
 if u, ok := a.currentUser(r); ok {
  order.UserID = u.ID
 }

 saved, err := a.store.AddOrder(order)
 if err != nil {
  writeError(w, http.StatusInternalServerError, "Не удалось сохранить заявку.")
  return
 }
 writeJSON(w, http.StatusCreated, saved)
}

func (a *API) listOrders(w http.ResponseWriter, _ *http.Request, u User) {
 writeJSON(w, http.StatusOK, a.store.OrdersFor(u.ID, u.Email))
} crede
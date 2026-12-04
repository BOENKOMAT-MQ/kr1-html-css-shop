package main

import (
 "crypto/rand"
 "crypto/sha256"
 "crypto/subtle"
 "encoding/hex"
 "encoding/json"
 "errors"
 "os"
 "sort"
 "strings"
 "sync"
 "time"
)

var (
 ErrEmailTaken = errors.New("email already registered")
 ErrNotFound   = errors.New("not found")
)

// Product — товар каталога (формат совпадает с js/products.js).
type Product struct {
 ID      string     `json:"id"`
 Name    string     `json:"name"`
 Cat     string     `json:"cat"`
 CatName string     `json:"catName"`
 Price   int        `json:"price"`
 Old     *int       `json:"old"`
 Img     string     `json:"img"`
 Media   string     `json:"media"`
 Badge   []string   `json:"badge"`
 Short   string     `json:"short"`
 Desc    string     `json:"desc"`
 Specs   [][]string `json:"specs"`
}

// User хранит соль и хеш пароля, но никогда не отдаётся клиенту целиком (см. publicUser).
type User struct {
 ID       string `json:"id"`
 Name     string `json:"name"`
 Email    string `json:"email"`
 Phone    string `json:"phone"`
 City     string `json:"city"`
 Salt     string `json:"salt"`
 PassHash string `json:"passHash"`
}

// Order — заявка из формы «Оформление заявки».
type Order struct {
 ID      string `json:"id"`
 UserID  string `json:"userId"`
 Date    string `json:"date"`
 Product string `json:"product"`
 Name    string `json:"name"`
 Email   string `json:"email"`
 Phone   string `json:"phone"`
 Topic   string `json:"topic"`
 Comment string `json:"comment"`
}

type dbFile struct {
 Users  []User              `json:"users"`
 Orders []Order             `json:"orders"`
 Favs   map[string][]string `json:"favorites"` // userID -> []productID
}

// Store — хранилище в памяти с сохранением в JSON-файл (для черновика вместо БД).
type Store struct {
 mu       sync.RWMutex
 dbPath   string
 products []Product
 byID     map[string]Product
 db       dbFile
}

func NewStore(productsPath, dbPath string) (*Store, error) {
 raw, err := os.ReadFile(productsPath)
 if err != nil {
  return nil, err
 }
 s := &Store{dbPath: dbPath, byID: map[string]Product{}}
 if err := json.Unmarshal(raw, &s.products); err != nil {
  return nil, err
 }
 for _, p := range s.products {
  s.byID[p.ID] = p
 }

 if raw, err := os.ReadFile(dbPath); err == nil {
  if err := json.Unmarshal(raw, &s.db); err != nil {
   return nil, err
  }
 } else if !os.IsNotExist(err) {
  return nil, err
 }
 if s.db.Favs == nil {
  s.db.Favs = map[string][]string{}
 }
 return s, nil
}

// save вызывается только при взятой блокировке на запись.
func (s *Store) save() error {
 raw, err := json.MarshalIndent(s.db, "", "  ")
 if err != nil {
  return err
 }
 tmp := s.dbPath + ".tmp"
 if err := os.WriteFile(tmp, raw, 0o600); err != nil {
  return err
 }
 return os.Rename(tmp, s.dbPath)
}

/* ---------- Товары ---------- */

func (s *Store) Products() []Product {
 out := make([]Product, len(s.products))
 copy(out, s.products)
 return out
}

func (s *Store) Product(id string) (Product, bool) {
 p, ok := s.byID[id]
 return p, ok
}

/* ---------- Пользователи ---------- */

func newID(prefix string) string {
 b := make([]byte, 6)
 _, _ = rand.Read(b)
 return prefix + hex.EncodeToString(b)
}

// ВНИМАНИЕ: для настоящего проекта замените на bcrypt (golang.org/x/crypto/bcrypt) или argon2.
func hashPassword(password, salt string) string {
 data := []byte(salt + password)
 sum := sha256.Sum256(data)
 for i := 0; i < 100000; i++ {
  buf := append(sum[:], data...)
  sum = sha256.Sum256(buf)
 }
 return hex.EncodeToString(sum[:])
}

func checkPassword(u User, password string) bool {
 got := hashPassword(password, u.Salt)
 return subtle.ConstantTimeCompare([]byte(got), []byte(u.PassHash)) == 1
}

func (s *Store) CreateUser(name, email, password string) (User, error) {
 s.mu.Lock()
 defer s.mu.Unlock()
 for _, u := range s.db.Users {
  if u.Email == email {
   return User{}, ErrEmailTaken
  }
 }
 salt := newID("")
 u := User{
  ID:       newID("u"),
  Name:     name,
  Email:    email,
  Salt:     salt,
  PassHash: hashPassword(password, salt),
 }
 s.db.Users = append(s.db.Users, u)
 return u, s.save()
}

func (s *Store) UserByEmail
Parking Page
u.Email


ail string) (User, bool) {
 s.mu.RLock()
 defer s.mu.RUnlock()
 for _, u := range s.db.Users {
  if u.Email == email {
   return u, true
  }
 }
 return User{}, false
}

func (s *Store) UserByID(id string) (User, bool) {
 s.mu.RLock()
 defer s.mu.RUnlock()
 for _, u := range s.db.Users {
  if u.ID == id {
   return u, true
  }
 }
 return User{}, false
}

// UpdateUser меняет только переданные (не nil) поля профиля.
func (s *Store) UpdateUser(id string, name, phone, city *string) (User, error) {
 s.mu.Lock()
 defer s.mu.Unlock()
 for i := range s.db.Users {
  if s.db.Users[i].ID != id {
   continue
  }
  if name != nil {
   s.db.Users[i].Name = *name
  }
  if phone != nil {
   s.db.Users[i].Phone = @id635923506 (*phone)
  }
  if city != nil {
   s.db.Users[i].City = *city
  }
  return s.db.Users[i], s.save()
 }
 return User{}, ErrNotFound
}

/* ---------- Заявки ---------- */

func (s *Store) AddOrder(o Order) (Order, error) {
 s.mu.Lock()
 defer s.mu.Unlock()
 o.ID = newID("o")
 o.Date = time.Now().Format("02.01.2006")
 s.db.Orders = append(s.db.Orders, o)
 return o, s.save()
}

// OrdersFor возвращает заявки пользователя (по id или e-mail), новые сверху.
func (s *Store) OrdersFor(userID, email string) []Order {
 s.mu.RLock()
 defer s.mu.RUnlock()
 out := []Order{}
 for i := len(s.db.Orders) - 1; i >= 0; i-- {
  o := s.db.Orders[i]
  if o.UserID == userID || o.Email == email {
   out = append(out, o)
  }
 }
 return out
}

/* ---------- Избранное ---------- */

func (s *Store) Favorites(userID string) []string {
 s.mu.RLock()
 defer s.mu.RUnlock()
 out := make([]string, len(s.db.Favs[userID]))
 copy(out, s.db.Favs[userID])
 return out
}

func (s *Store) SetFavorite(userID, productID string, on bool) error {
 s.mu.Lock()
 defer s.mu.Unlock()
 set := map[string]bool{}
 for _, id := range s.db.Favs[userID] {
  set[id] = true
 }
 if on {
  set[productID] = true
 } else {
  delete(set, productID)
 }
 list := make([]string, 0, len(set))
 for id := range set {
  list = append(list, id)
 }
 sort.Strings(list)
 s.db.Favs[userID] = list
 return s.save()
}

func normalizeEmail(email string) string {
 return strings.ToLower(strings.TrimSpace(email))
}
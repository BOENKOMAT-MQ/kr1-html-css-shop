package main

import (
 "context"
 "errors"
 "flag"
 "log"
 "net/http"
 "os"
 "os/signal"
 "path/filepath"
 "strings"
 "syscall"
 "time"
)

func main() {
 addr := flag.String("addr", ":8080", "адрес сервера")
 static := flag.String("static", "..", "папка с фронтендом (index.html, css, js, images)")
 dataDir := flag.String("data", "data", "папка с products.json и db.json")
 origin := flag.String("cors", "", "разрешённый Origin для CORS (например http://localhost:5500); пусто — CORS выключен")
 flag.Parse()

 store, err := NewStore(
  filepath.Join(*dataDir, "products.json"),
  filepath.Join(*dataDir, "db.json"),
 )
 if err != nil {
  log.Fatalf("не удалось открыть хранилище: %v", err)
 }

 mux := http.NewServeMux()
 NewAPI(store).Routes(mux)
 mux.Handle("/", staticHandler(*static))

 srv := &http.Server{
  Addr:              *addr,
  Handler:           logRequests(cors(*origin, mux)),
  ReadHeaderTimeout: 5 * time.Second,
 }

 ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
 defer stop()

 go func() {
  log.Printf("сервер запущен: http://localhost%s (фронтенд: %s)", *addr, *static)
  if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
   log.Fatalf("ошибка сервера: %v", err)
  }
 }()

 <-ctx.Done()
 shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
 defer cancel()
 _ = srv.Shutdown(shutdownCtx)
 log.Println("сервер остановлен")
}

// staticHandler отдаёт фронтенд, но закрывает папку backend и скрытые файлы (.git, .env).
func staticHandler(dir string) http.Handler {
 files := http.FileServer(http.Dir(dir))
 return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
  for _, part := range strings.Split(r.URL.Path, "/") {
   if part == "backend" || (strings.HasPrefix(part, ".") && part != "") {
    http.NotFound(w, r)
    return
   }
  }
  files.ServeHTTP(w, r)
 })
}

func cors(origin string, next http.Handler) http.Handler {
 if origin == "" {
  return next
 }
 return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
  w.Header().Set("Access-Control-Allow-Origin", origin)
  w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
  w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
  if r.Method == http.MethodOptions {
   w.WriteHeader(http.StatusNoContent)
   return
  }
  next.ServeHTTP(w, r)
 })
}

func logRequests(next http.Handler) http.Handler {
 return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
  start := time.Now()
  next.ServeHTTP(w, r)
  log.Printf("%s %s (%s)", r.Method, r.URL.Path, time.Since(start).Round(time.Millisecond))
 })
}
package main

import (
 "crypto/rand"
 "encoding/hex"
 "sync"
 "time"
)

const sessionTTL = 7 * 24 * time.Hour

type session struct {
 userID  string
 expires time.Time
}

// Sessions — простые токены в памяти (после перезапуска сервера нужно войти заново).
type Sessions struct {
 mu   sync.Mutex
 list map[string]session
}

func NewSessions() *Sessions {
 return &Sessions{list: map[string]session{}}
}

func (s *Sessions) Create(userID string) string {
 b := make([]byte, 32)
 _, _ = rand.Read(b)
 token := hex.EncodeToString(b)
 s.mu.Lock()
 s.list[token] = session{userID: userID, expires: time.Now().Add(sessionTTL)}
 s.mu.Unlock()
 return token
}

func (s *Sessions) Get(token string) (string, bool) {
 s.mu.Lock()
 defer s.mu.Unlock()
 sess, ok := s.list[token]
 if !ok {
  return "", false
 }
 if time.Now().After(sess.expires) {
  delete(s.list, token)
  return "", false
 }
 return sess.userID, true
}

func (s *Sessions) Delete(token string) {
 s.mu.Lock()
 delete(s.list, token)
 s.mu.Unlock()
}
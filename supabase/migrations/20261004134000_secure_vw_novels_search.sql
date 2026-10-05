-- Fix security vulnerability: view bypassing RLS
ALTER VIEW vw_novels_search SET (security_invoker = true);

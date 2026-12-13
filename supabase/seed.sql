-- HTIB CONNECT : seed idempotent des permissions et des 25 groupes scolaires
-- Peut être relancé plusieurs fois sans créer de doublons.
select seed_default_htib_data();

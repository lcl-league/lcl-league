# test helper: when the bowler is asked to type again, keep his digits (as the clock would)
import psycopg2.extensions as E
class K(E.cursor):
    def execute(self, s, a=()):
        if s.strip().startswith("select mp_bat"):
            m=a[0]
            super().execute("select o.bowl_digits, o.ball_next from mp_overs o join mp_matches x on x.id=o.match_id join mp_innings i on i.match_id=o.match_id and i.inns=x.inns and o.inns=x.inns and o.over_no=i.over_no where o.match_id=%s and o.status='bowl' and o.bowl_digits is not null and not o.fh_extra",(m,))
            r=self.fetchone()
            if r:
                super().execute("select set_config('lcl.mp_bot','1',false)"); super().execute("select mp_bowl(%s,%s)",(m,r[0][r[1]-1:])); super().execute("select set_config('lcl.mp_bot','',false)")
        return super().execute(s,a)
def install(c): return c.cursor(cursor_factory=K)

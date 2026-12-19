import { Card, CardHeader, CardContent } from "./Card";
import { motion } from "motion/react";
function StatCard({ title, value, icon, change, delay = 0 }) {
  return <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay }}
  >
      <Card className="group overflow-hidden hover:-translate-y-1 hover:shadow-xl">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <h3 className="text-sm text-muted-foreground">{title}</h3>
          {icon && <div className="rounded-xl bg-primary/10 p-2 text-primary transition-transform duration-300 group-hover:scale-110">{icon}</div>}
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-semibold">{value}</div>
          {change && <p className={`text-sm mt-1 ${change.positive ? "text-success" : "text-destructive"}`}>
              {change.positive ? "+" : ""}{change.value}
            </p>}
        </CardContent>
      </Card>
    </motion.div>;
}
export {
  StatCard
};

//! Emit manifest schema v0.1 to stdout.
//! Usage: cargo run -p phys-schema --release > content/schemas/manifest.v0.1.schema.json
fn main() {
    println!("{}", phys_schema::schema_json());
}

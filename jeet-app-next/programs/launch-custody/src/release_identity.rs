//! Stable Mainnet identity evidence, built from the same constants used by admission and custody.
use super::*;

#[repr(C)]
#[derive(Clone, Copy)]
pub struct ReleaseIdentity {
    magic: [u8; 8],
    program: Pubkey,
    containment: Pubkey,
    treasury: Pubkey,
}

const _: () = assert!(core::mem::size_of::<ReleaseIdentity>() == 104);

#[used]
#[no_mangle]
pub static JEET_MAINNET_RELEASE_IDENTITY: ReleaseIdentity = ReleaseIdentity {
    magic: *b"JEETID01",
    program: ID,
    containment: CONTAINMENT_AUTHORITY,
    treasury: fees::TREASURY,
};

pub fn matches_program(program: &Pubkey) -> bool {
    // SAFETY: the pointer targets a properly aligned, immutable static with no
    // concurrent writer. Volatile access retains the entire linked identity
    // object even when LLVM lowers Pubkey comparisons into instruction immediates.
    let identity = unsafe { core::ptr::read_volatile(&JEET_MAINNET_RELEASE_IDENTITY) };
    identity.magic == *b"JEETID01" && identity.program == *program
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn release_record_binds_runtime_program_and_approved_authorities() {
        assert_eq!(core::mem::size_of::<ReleaseIdentity>(), 104);
        assert!(matches_program(&id()));
        assert!(!matches_program(&Pubkey::new_unique()));
        assert_eq!(JEET_MAINNET_RELEASE_IDENTITY.containment, CONTAINMENT_AUTHORITY);
        assert_eq!(JEET_MAINNET_RELEASE_IDENTITY.treasury, fees::TREASURY);
        assert_eq!(fees::TREASURY.to_string(), "HVx69FZYW1bBkyK3RaVLNhhAPETZK9tA7E3CrHjrJ1wP");
    }
}
